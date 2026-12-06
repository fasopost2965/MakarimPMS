import {
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { CanActivate } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.service';
import { AUTHENTICATED_ONLY_KEY } from '../decorators/authenticated-only.decorator';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import {
  PERMISSION_KEY,
  RequiredPermission,
} from '../decorators/require-permission.decorator';
import type { AuthenticatedUser } from '../types/authenticated-user';

// Vérifie la permission déclarée par @RequirePermission(module, action)
// contre les RolePermission actuelles du rôle de l'utilisateur — une requête
// fraîche à chaque appel (pas de cache, pas de valeur figée dans le JWT),
// pour que retirer une permission à un rôle prenne effet immédiatement sans
// attendre l'expiration du token. S'exécute après JwtAuthGuard (ordre des
// providers APP_GUARD dans AppModule) : req.user est déjà peuplé.
//
// Lot A (ADR-006 INV-SEC-001 / INV-SEC-007) — strictement fail-closed : toute
// route non-@Public() et non-@AuthenticatedOnly() DOIT porter un décorateur
// @RequirePermission(...) explicite, et chaque refus 403 est journalisé.
@Injectable()
export class PermissionsGuard implements CanActivate {
  private readonly logger = new Logger(PermissionsGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(
      IS_PUBLIC_KEY,
      targets,
    );
    if (isPublic) {
      return true;
    }

    const isAuthenticatedOnly = this.reflector.getAllAndOverride<boolean>(
      AUTHENTICATED_ONLY_KEY,
      targets,
    );
    if (isAuthenticatedOnly) {
      return true;
    }

    const required = this.reflector.getAllAndOverride<
      RequiredPermission | undefined
    >(PERMISSION_KEY, targets);

    const request = context.switchToHttp().getRequest<{
      user?: AuthenticatedUser;
      method?: string;
      url?: string;
    }>();
    const user = request.user;
    if (!user) {
      throw new UnauthorizedException();
    }

    if (!required) {
      this.logger.warn(
        `RBAC fail-closed: route ${request.method ?? '?'} ${request.url ?? '?'} sans @RequirePermission (userId=${user.sub}, roleId=${user.roleId})`,
      );
      throw new ForbiddenException(
        'Accès refusé : permission non déclarée sur cette route.',
      );
    }

    const grant = await this.prisma.permission.findFirst({
      where: {
        module: required.module,
        action: required.action,
        roles: { some: { roleId: user.roleId } },
      },
    });

    if (!grant) {
      this.logger.warn(
        `RBAC 403 Forbidden: userId=${user.sub} roleId=${user.roleId} route=${request.method ?? '?'} ${request.url ?? '?'} required=${required.module}:${required.action}`,
      );
      throw new ForbiddenException(
        `Permission requise : ${required.module}:${required.action}.`,
      );
    }

    return true;
  }
}
