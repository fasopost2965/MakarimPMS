import {
  Injectable,
  UnauthorizedException,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { randomBytes, randomUUID } from 'node:crypto';
import { AuditAction, AuditEntity, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MailerService } from '../notifications/mailer.service';
import { LoginDto } from './dto/login.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateRolePermissionsDto } from './dto/update-role-permissions.dto';
import type { AuthenticatedUser } from '../../common/types/authenticated-user';

const RESET_TOKEN_TTL_MINUTES = 30;
const BCRYPT_SALT_ROUNDS = 10;
// CH-026(c) — verrouillage de compte : réutilise LoginLog (aucune migration,
// la table existait déjà pour l'audit succès/échec, CLAUDE.md règle 4) plutôt
// qu'un champ dédié type `lockedUntil`. Verrouillé si les LOCKOUT_THRESHOLD
// tentatives les plus récentes dans la fenêtre glissante sont TOUTES des
// échecs — un succès (ou une fenêtre qui expire) débloque naturellement,
// sans tâche de fond ni cron (cohérent avec l'absence de cron dans ce
// projet, CLAUDE.md). Compromis assumé (documenté en RD) : un verrouillage
// révèle qu'un compte existe (message distinct de « identifiants
// invalides ») — tradeoff connu et accepté de tout mécanisme de
// verrouillage de compte (OWASP), impact limité pour un effectif de
// quelques employés.
const LOCKOUT_THRESHOLD = 5;
const LOCKOUT_WINDOW_MINUTES = 15;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly mailerService: MailerService,
    private readonly auditService: AuditService,
  ) {}

  // Vérifie le mot de passe (bcrypt, jamais en clair) et journalise la
  // tentative (succès ou échec — CLAUDE.md règle 4, trace d'audit) via
  // LoginLog — partagé par login() (jeton desktop complet) et
  // loginMobile() (F9, jeton mobile à portée réduite) : un seul chemin de
  // vérification des identifiants, jamais dupliqué.
  private async authenticateCredentials(dto: LoginDto, ip: string | undefined) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      omit: { motDePasseHash: false },
      include: { role: true },
    });

    if (user && (await this.isLockedOut(user.id))) {
      // Tentative comptée comme un échec supplémentaire : un attaquant qui
      // continue d'essayer pendant le verrouillage reste verrouillé en
      // continu plutôt que de voir la fenêtre glissante expirer sous lui.
      await this.prisma.loginLog.create({
        data: { userId: user.id, succes: false, ip },
      });
      throw new UnauthorizedException(
        `Compte temporairement verrouillé après ${LOCKOUT_THRESHOLD} échecs de connexion. Réessayez dans quelques minutes.`,
      );
    }

    const passwordValid = user
      ? await bcrypt.compare(dto.motDePasse, user.motDePasseHash)
      : false;

    if (!user || !passwordValid || !user.actif) {
      if (user) {
        await this.prisma.loginLog.create({
          data: { userId: user.id, succes: false, ip },
        });
      }
      throw new UnauthorizedException('Identifiants invalides.');
    }

    await this.prisma.loginLog.create({
      data: { userId: user.id, succes: true, ip },
    });

    return user;
  }

  // Verrouillé si les LOCKOUT_THRESHOLD tentatives les plus récentes (dans
  // la fenêtre glissante) sont toutes des échecs. Moins de THRESHOLD lignes
  // dans la fenêtre, ou un succès parmi elles => pas verrouillé.
  private async isLockedOut(userId: number): Promise<boolean> {
    const windowStart = new Date(
      Date.now() - LOCKOUT_WINDOW_MINUTES * 60 * 1000,
    );
    const recentLogs = await this.prisma.loginLog.findMany({
      where: { userId, createdAt: { gte: windowStart } },
      orderBy: { createdAt: 'desc' },
      take: LOCKOUT_THRESHOLD,
      select: { succes: true },
    });
    return (
      recentLogs.length === LOCKOUT_THRESHOLD &&
      recentLogs.every((log) => !log.succes)
    );
  }

  // Connexion desktop : émet une paire access/refresh token complète.
  async login(dto: LoginDto, ip: string | undefined) {
    const user = await this.authenticateCredentials(dto, ip);

    return this.issueTokens({
      sub: user.id,
      email: user.email,
      roleId: user.roleId,
      roleName: user.role.nom,
    });
  }

  // F9 — connexion mobile housekeeping : mêmes identifiants/mot de passe
  // que le desktop (un seul compte User par employé, pas de second
  // référentiel), mais un unique jeton à portée réduite (scope
  // "mobile-housekeeping") et TTL bien plus court que l'access token
  // desktop — jamais de refresh token mobile (ré-authentification
  // périodique volontairement simple plutôt qu'un second flux de refresh à
  // sécuriser). Même secret JWT_ACCESS_SECRET (déjà validé par
  // assertStrongSecrets) — pas de secret parallèle à gérer.
  async loginMobile(dto: LoginDto, ip: string | undefined) {
    const user = await this.authenticateCredentials(dto, ip);

    const expiresIn = this.config.get<string>(
      'MOBILE_JWT_EXPIRES_IN',
      '8h',
    ) as unknown as number;

    const accessToken = await this.jwt.signAsync(
      {
        sub: user.id,
        email: user.email,
        roleId: user.roleId,
        roleName: user.role.nom,
        scope: 'mobile-housekeeping',
      } satisfies AuthenticatedUser,
      {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn,
      },
    );

    return { accessToken };
  }

  // CH-026(f) — rotation à usage unique : un refresh token n'est valide que
  // pour un seul appel, révoqué ici avant d'en émettre un nouveau. Un jeton
  // volé et rejoué après que le titulaire légitime a déjà rafraîchi échoue
  // désormais (auparavant, un JWT stateless restait valable jusqu'à
  // expiration naturelle quel que soit le nombre de réutilisations).
  async refresh(refreshToken: string) {
    let payload: AuthenticatedUser;
    try {
      payload = await this.jwt.verifyAsync<AuthenticatedUser>(refreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Refresh token invalide ou expiré.');
    }

    // Filet de sécurité : un jeton signé avant le déploiement de CH-026(f)
    // (donc sans jti) reste cryptographiquement valide jusqu'à son
    // expiration naturelle mais n'a pas de ligne RefreshToken associée —
    // rejeté explicitement plutôt que de planter sur `payload.jti: undefined`.
    const stored = payload.jti
      ? await this.prisma.refreshToken.findUnique({
          where: { jti: payload.jti },
        })
      : null;
    if (!stored || stored.revokedAt) {
      throw new UnauthorizedException('Refresh token invalide ou expiré.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { role: true },
    });
    if (!user || !user.actif) {
      throw new UnauthorizedException('Utilisateur introuvable ou inactif.');
    }

    await this.prisma.refreshToken.update({
      where: { jti: stored.jti },
      data: { revokedAt: new Date() },
    });

    return this.issueTokens({
      sub: user.id,
      email: user.email,
      roleId: user.roleId,
      roleName: user.role.nom,
    });
  }

  // Révocation explicite à la déconnexion — idempotent et tolérant (jeton
  // déjà expiré/invalide/absent de la table) : un logout doit toujours
  // réussir du point de vue de l'utilisateur, jamais bloquer sur un état de
  // jeton déjà incohérent (updateMany plutôt que update : 0 ligne modifiée
  // ne lève aucune erreur, contrairement à un update sur un jti inconnu).
  async logout(refreshToken: string): Promise<void> {
    let payload: AuthenticatedUser;
    try {
      payload = await this.jwt.verifyAsync<AuthenticatedUser>(refreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      return;
    }
    if (!payload.jti) return;
    await this.prisma.refreshToken.updateMany({
      where: { jti: payload.jti, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  // Génère un jeton de réinitialisation à usage unique, expirant après 30
  // minutes, et l'envoie exclusivement par email (CH-002,
  // docs/governance/REGISTRE_CHANTIERS.md — corrige l'exposition directe du
  // jeton dans la réponse HTTP qui permettait une prise de contrôle de
  // compte en un seul appel non authentifié, sans jamais avoir accès à la
  // boîte mail de la victime). Le contrat de réponse est désormais
  // strictement identique que le compte existe ou non — ni le jeton ni un
  // champ optionnel distinctif ne doivent permettre de déduire l'existence
  // d'un compte via la forme de la réponse (pas seulement via son contenu).
  async forgotPassword(email: string) {
    const message = 'Si ce compte existe, un lien a été envoyé par email.';
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      return { message };
    }

    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(
      Date.now() + RESET_TOKEN_TTL_MINUTES * 60 * 1000,
    );

    await this.prisma.passwordResetToken.create({
      data: { userId: user.id, token, expiresAt },
    });

    // Dégradation gracieuse déjà portée par MailerService (SMTP_HOST absent
    // => journalisé, jamais d'exception) — cohérent avec le reste du
    // module notifications, aucune logique de repli à dupliquer ici.
    const frontendUrl = this.config.get<string>('FRONTEND_URL');
    const resetLink = frontendUrl
      ? `${frontendUrl}/?resetToken=${token}`
      : null;
    await this.mailerService.send(
      user.email,
      'Réinitialisation de votre mot de passe — PMS Hôtel Makarim',
      `<p>Une réinitialisation de mot de passe a été demandée pour ce compte.</p>
<p>Code de réinitialisation (valable ${RESET_TOKEN_TTL_MINUTES} minutes) : <strong>${token}</strong></p>
${resetLink ? `<p>Ou cliquez sur ce lien pour préremplir le code : <a href="${resetLink}">${resetLink}</a></p>` : ''}
<p>Si vous n'êtes pas à l'origine de cette demande, ignorez cet email.</p>`,
    );

    return { message };
  }

  async resetPassword(token: string, nouveauMotDePasse: string) {
    const resetToken = await this.prisma.passwordResetToken.findUnique({
      where: { token },
    });

    if (
      !resetToken ||
      resetToken.utiliseAt !== null ||
      resetToken.expiresAt < new Date()
    ) {
      throw new BadRequestException(
        'Lien de réinitialisation invalide ou expiré.',
      );
    }

    const motDePasseHash = await bcrypt.hash(
      nouveauMotDePasse,
      BCRYPT_SALT_ROUNDS,
    );

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: resetToken.userId },
        data: { motDePasseHash },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: resetToken.id },
        data: { utiliseAt: new Date() },
      }),
      // Lot A — révoque immédiatement toutes les sessions actives (7j) lors
      // d'une réinitialisation de mot de passe.
      this.prisma.refreshToken.updateMany({
        where: { userId: resetToken.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return { message: 'Mot de passe mis à jour.' };
  }

  // CH-011 — alimente le gating RBAC frontend : identité + permissions
  // effectives de l'utilisateur courant, recalculées à chaque appel (même
  // requête fraîche que PermissionsGuard, jamais mises en cache dans le
  // JWT — retirer une permission à un rôle doit se refléter immédiatement
  // ici aussi, pas seulement côté serveur). `sub`/`roleId`/`roleName`
  // proviennent du payload JWT déjà décodé (CurrentUser) — seules les
  // permissions nécessitent une lecture base.
  async me(user: AuthenticatedUser) {
    const permissions = await this.prisma.permission.findMany({
      where: { roles: { some: { roleId: user.roleId } } },
      select: { module: true, action: true },
      orderBy: [{ module: 'asc' }, { action: 'asc' }],
    });

    return {
      id: user.sub,
      email: user.email,
      roleId: user.roleId,
      roleName: user.roleName,
      permissions: permissions.map((p) => `${p.module}:${p.action}`),
    };
  }

  // Rôles considérés "actifs" pour la landing page : ceux ayant au moins une
  // permission accordée. Maintenance/RH existent déjà en base (seed) mais
  // n'apparaissent pas tant qu'aucune permission ne leur est attribuée —
  // évite d'afficher un profil de connexion pour un module qui n'existe pas
  // encore côté métier.
  async rolesActifs() {
    const roles = await this.prisma.role.findMany({
      where: { permissions: { some: {} } },
      select: { id: true, nom: true },
      orderBy: { nom: 'asc' },
    });
    return roles;
  }

  // Handoff design final, lot 6 (Parametres.dc.html, matrice RBAC) —
  // lecture seule, jamais une source de vérité alternative : reflet direct
  // de RolePermission (backend/prisma/schema.prisma), la même table que
  // PermissionsGuard vérifie à chaque requête. Aucune agrégation par
  // "niveau" (lecture/écriture/total) n'est stockée en base — calculée ici
  // à la volée à partir des actions réellement présentes.
  async getRbacMatrix() {
    const [roles, permissions] = await Promise.all([
      this.prisma.role.findMany({
        select: {
          id: true,
          nom: true,
          permissions: {
            select: {
              permission: { select: { id: true, module: true, action: true } },
            },
          },
        },
        orderBy: { nom: 'asc' },
      }),
      this.prisma.permission.findMany({
        select: { id: true, module: true, action: true },
        orderBy: [{ module: 'asc' }, { action: 'asc' }],
      }),
    ]);

    const modules = [...new Set(permissions.map((p) => p.module))].sort();

    return {
      modules,
      allPermissions: permissions,
      roles: roles.map((role) => ({
        id: role.id,
        nom: role.nom,
        actionsParModule: modules.reduce<Record<string, string[]>>(
          (acc, module) => {
            acc[module] = role.permissions
              .map((rp) => rp.permission)
              .filter((p) => p.module === module)
              .map((p) => p.action);
            return acc;
          },
          {},
        ),
      })),
    };
  }

  // --- Administration des comptes utilisateurs & rôles (Option A) --------

  private readonly userSafeSelect = {
    id: true,
    nom: true,
    email: true,
    actif: true,
    roleId: true,
    role: { select: { id: true, nom: true } },
    createdAt: true,
  } as const;

  async listUsers() {
    return this.prisma.user.findMany({
      where: { deletedAt: null },
      select: this.userSafeSelect,
      orderBy: { nom: 'asc' },
    });
  }

  async createUser(dto: CreateUserDto, actorUserId?: number) {
    const email = dto.email.trim().toLowerCase();
    const nom = dto.nom.trim();

    const [role, existing] = await Promise.all([
      this.prisma.role.findUnique({ where: { id: dto.roleId } }),
      this.prisma.user.findUnique({ where: { email } }),
    ]);

    if (!role) {
      throw new NotFoundException(`Rôle ${dto.roleId} introuvable.`);
    }
    if (existing) {
      throw new ConflictException(
        `Un compte utilisateur existe déjà avec l'adresse ${email}.`,
      );
    }

    const motDePasseHash = await bcrypt.hash(
      dto.motDePasse,
      BCRYPT_SALT_ROUNDS,
    );
    const auditMotif =
      dto.motif?.trim() ||
      `Création du compte utilisateur ${email} (${role.nom})`;

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          nom,
          email,
          motDePasseHash,
          roleId: role.id,
          actif: true,
        },
        select: this.userSafeSelect,
      });

      await this.auditService.writeLog(tx, {
        userId: actorUserId,
        action: AuditAction.UPDATE_HOTEL_CONFIG,
        targetEntity: AuditEntity.HotelConfig,
        targetId: created.id,
        newValue: {
          operation: 'CREATE_USER',
          nom: created.nom,
          email: created.email,
          roleId: created.roleId,
          roleNom: created.role.nom,
          actif: created.actif,
        },
        motif: auditMotif,
      });

      return created;
    });
  }

  async updateUser(
    id: number,
    dto: UpdateUserDto,
    currentUser: AuthenticatedUser,
  ) {
    const existing = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: this.userSafeSelect,
    });
    if (!existing) {
      throw new NotFoundException(`Utilisateur ${id} introuvable.`);
    }

    if (
      id === currentUser.sub &&
      (dto.actif === false ||
        (dto.roleId !== undefined && dto.roleId !== existing.roleId))
    ) {
      throw new BadRequestException(
        'Vous ne pouvez pas désactiver votre propre compte ni modifier votre propre rôle Administrateur.',
      );
    }

    let targetRoleName = existing.role.nom;
    if (dto.roleId !== undefined && dto.roleId !== existing.roleId) {
      const role = await this.prisma.role.findUnique({
        where: { id: dto.roleId },
      });
      if (!role) {
        throw new NotFoundException(`Rôle ${dto.roleId} introuvable.`);
      }
      targetRoleName = role.nom;
    }

    const auditMotif =
      dto.motif?.trim() ||
      `Mise à jour du compte utilisateur ${existing.email}`;

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id },
        data: {
          ...(dto.nom !== undefined ? { nom: dto.nom.trim() } : {}),
          ...(dto.roleId !== undefined ? { roleId: dto.roleId } : {}),
          ...(dto.actif !== undefined ? { actif: dto.actif } : {}),
        },
        select: this.userSafeSelect,
      });

      if (dto.actif === false) {
        await tx.refreshToken.updateMany({
          where: { userId: id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      const oldValue: Record<string, string | number | boolean> = {
        operation: 'UPDATE_USER',
      };
      const newValue: Record<string, string | number | boolean> = {
        operation: 'UPDATE_USER',
      };
      if (dto.nom !== undefined) {
        oldValue.nom = existing.nom;
        newValue.nom = updated.nom;
      }
      if (dto.roleId !== undefined) {
        oldValue.roleId = existing.roleId;
        oldValue.roleNom = existing.role.nom;
        newValue.roleId = updated.roleId;
        newValue.roleNom = targetRoleName;
      }
      if (dto.actif !== undefined) {
        oldValue.actif = existing.actif;
        newValue.actif = updated.actif;
      }

      await this.auditService.writeLog(tx, {
        userId: currentUser.sub,
        action: AuditAction.UPDATE_HOTEL_CONFIG,
        targetEntity: AuditEntity.HotelConfig,
        targetId: id,
        oldValue,
        newValue,
        motif: auditMotif,
      });

      return updated;
    });
  }

  async updateRolePermissions(
    roleId: number,
    dto: UpdateRolePermissionsDto,
    actorUserId?: number,
  ) {
    const role = await this.prisma.role.findUnique({
      where: { id: roleId },
      include: {
        permissions: {
          include: {
            permission: { select: { id: true, module: true, action: true } },
          },
        },
      },
    });
    if (!role) {
      throw new NotFoundException(`Rôle ${roleId} introuvable.`);
    }
    if (role.nom === 'Administrateur') {
      throw new BadRequestException(
        'Les permissions du rôle Administrateur ne peuvent pas être restreintes.',
      );
    }

    let targetPermissions: Array<{
      id: number;
      module: string;
      action: string;
    }> = [];

    if (dto.permissionIds !== undefined) {
      const uniqueIds = [...new Set(dto.permissionIds)];
      targetPermissions =
        uniqueIds.length > 0
          ? await this.prisma.permission.findMany({
              where: { id: { in: uniqueIds } },
              select: { id: true, module: true, action: true },
            })
          : [];
      if (targetPermissions.length !== uniqueIds.length) {
        throw new BadRequestException(
          'Un ou plusieurs identifiants de permission sont introuvables.',
        );
      }
    } else if (dto.permissions !== undefined) {
      const allPerms = await this.prisma.permission.findMany({
        select: { id: true, module: true, action: true },
      });
      const permByKey = new Map(
        allPerms.map((p) => [`${p.module}:${p.action}`, p]),
      );
      const seenIds = new Set<number>();
      for (const pair of dto.permissions) {
        const found = permByKey.get(`${pair.module}:${pair.action}`);
        if (!found) {
          throw new BadRequestException(
            `Permission inconnue : ${pair.module}:${pair.action}.`,
          );
        }
        if (!seenIds.has(found.id)) {
          seenIds.add(found.id);
          targetPermissions.push(found);
        }
      }
    } else {
      throw new BadRequestException(
        'Fournissez permissions ou permissionIds pour mettre à jour ce rôle.',
      );
    }

    const oldKeys = role.permissions
      .map((rp) => `${rp.permission.module}:${rp.permission.action}`)
      .sort();
    const newKeys = targetPermissions
      .map((p) => `${p.module}:${p.action}`)
      .sort();
    const auditMotif =
      dto.motif?.trim() || `Mise à jour des permissions du rôle ${role.nom}`;

    await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { roleId } });
      if (targetPermissions.length > 0) {
        await tx.rolePermission.createMany({
          data: targetPermissions.map((p) => ({
            roleId,
            permissionId: p.id,
          })),
          skipDuplicates: true,
        });
      }

      await this.auditService.writeLog(tx, {
        userId: actorUserId,
        action: AuditAction.UPDATE_HOTEL_CONFIG,
        targetEntity: AuditEntity.HotelConfig,
        targetId: roleId,
        oldValue: {
          operation: 'UPDATE_ROLE_PERMISSIONS',
          roleNom: role.nom,
          permissions: oldKeys,
        },
        newValue: {
          operation: 'UPDATE_ROLE_PERMISSIONS',
          roleNom: role.nom,
          permissions: newKeys,
        },
        motif: auditMotif,
      });
    });

    const actionsParModule = targetPermissions.reduce<Record<string, string[]>>(
      (acc, p) => {
        if (!acc[p.module]) acc[p.module] = [];
        acc[p.module].push(p.action);
        return acc;
      },
      {},
    );

    return {
      id: role.id,
      nom: role.nom,
      actionsParModule,
    };
  }

  private async issueTokens(payload: AuthenticatedUser) {
    // Cast via `unknown` : @nestjs/jwt type expiresIn en littéral template
    // ("15m", "7d"...) alors que ConfigService.get renvoie un `string`
    // générique — la valeur reste une chaîne de durée valide au runtime
    // (parsée par la lib `ms`), seul le typage statique est contourné ici.
    const accessExpiresIn = this.config.get<string>(
      'JWT_ACCESS_EXPIRES_IN',
      '15m',
    ) as unknown as number;
    const refreshExpiresIn = this.config.get<string>(
      'JWT_REFRESH_EXPIRES_IN',
      '7d',
    ) as unknown as number;

    // jti uniquement sur le refresh token (CH-026(f)) — l'access token
    // reste stateless, aucune ligne à créer pour lui.
    const jti = randomUUID();
    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(payload, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: accessExpiresIn,
      }),
      this.jwt.signAsync({ ...payload, jti } satisfies AuthenticatedUser, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: refreshExpiresIn,
      }),
    ]);

    const { exp } = this.jwt.decode<{ exp: number }>(refreshToken);
    await this.prisma.refreshToken.create({
      data: { jti, userId: payload.sub, expiresAt: new Date(exp * 1000) },
    });

    return { accessToken, refreshToken };
  }

  async hasPermission(
    userId: number,
    module: string,
    action: string,
    tx?: Prisma.TransactionClient,
  ): Promise<boolean> {
    const prisma = tx ?? this.prisma;
    const user = await prisma.user.findUnique({
      where: { id: userId, deletedAt: null },
      select: { roleId: true, actif: true },
    });
    if (!user || !user.actif) {
      return false;
    }
    const grant = await prisma.permission.findFirst({
      where: {
        module,
        action,
        roles: { some: { roleId: user.roleId } },
      },
    });
    return grant !== null;
  }
}
