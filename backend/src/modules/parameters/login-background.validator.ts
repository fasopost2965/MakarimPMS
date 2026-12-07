import { BadRequestException } from '@nestjs/common';

export const LOGIN_BG_MIN_WIDTH = 800;
export const LOGIN_BG_MIN_HEIGHT = 500;
export const LOGIN_BG_MAX_WIDTH = 6000;
export const LOGIN_BG_MAX_HEIGHT = 4000;
export const LOGIN_BG_MAX_BYTES = 4 * 1024 * 1024; // 4 Mo
export const LOGIN_BG_MAX_URL_LENGTH = 2048;

const DATA_URI_REGEX = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/;

export interface ImageDimensions {
  width: number;
  height: number;
}

/**
 * Extrait les dimensions (largeur × hauteur) d'un buffer PNG, JPEG ou WebP
 * sans dépendance native externe. Retourne null si l'en-tête binaire ne
 * correspond pas au format annoncé.
 */
export function extractImageDimensions(
  buffer: Buffer,
  format: 'jpeg' | 'png' | 'webp',
): ImageDimensions | null {
  if (format === 'png') {
    // Signature PNG (8 octets) + IHDR chunk (length 4 + 'IHDR' 4 + width 4 + height 4)
    if (buffer.length < 24) return null;
    const isPng =
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a;
    if (!isPng) return null;
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    return width > 0 && height > 0 ? { width, height } : null;
  }

  if (format === 'webp') {
    // RIFF....WEBP
    if (buffer.length < 30) return null;
    if (
      buffer.toString('ascii', 0, 4) !== 'RIFF' ||
      buffer.toString('ascii', 8, 12) !== 'WEBP'
    ) {
      return null;
    }
    const chunkType = buffer.toString('ascii', 12, 16);
    if (chunkType === 'VP8X' && buffer.length >= 30) {
      const width = 1 + (buffer[24] | (buffer[25] << 8) | (buffer[26] << 16));
      const height = 1 + (buffer[27] | (buffer[28] << 8) | (buffer[29] << 16));
      return { width, height };
    }
    if (chunkType === 'VP8 ' && buffer.length >= 30) {
      const width = buffer.readUInt16LE(26) & 0x3fff;
      const height = buffer.readUInt16LE(28) & 0x3fff;
      return width > 0 && height > 0 ? { width, height } : null;
    }
    if (chunkType === 'VP8L' && buffer.length >= 25) {
      const bits = buffer.readUInt32LE(21);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >> 14) & 0x3fff) + 1;
      return { width, height };
    }
    return null;
  }

  if (format === 'jpeg') {
    if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
      return null;
    }
    let offset = 2;
    while (offset + 4 <= buffer.length) {
      if (buffer[offset] !== 0xff) {
        offset++;
        continue;
      }
      while (offset < buffer.length && buffer[offset] === 0xff) {
        offset++;
      }
      if (offset >= buffer.length) break;
      const marker = buffer[offset];
      offset++;
      // Marqueurs SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof) {
        if (offset + 7 > buffer.length) return null;
        const height = buffer.readUInt16BE(offset + 3);
        const width = buffer.readUInt16BE(offset + 5);
        return width > 0 && height > 0 ? { width, height } : null;
      }
      if (marker === 0xd9 || marker === 0xda) break; // EOI / SOS
      if (offset + 2 > buffer.length) break;
      const segLen = buffer.readUInt16BE(offset);
      if (segLen < 2) break;
      offset += segLen;
    }
    return null;
  }

  return null;
}

/**
 * Valide et normalise `loginBackgroundUrl` pour HotelConfig.
 * - `null` ou chaîne vide -> `null` (réinitialisation vers l'image par défaut).
 * - URL `http://` ou `https://` -> vérifie le protocole et la longueur.
 * - Data URI `data:image/(jpeg|png|webp);base64,...` -> vérifie la taille,
 *   la signature binaire et les dimensions (800×500 à 6000×4000 px, format paysage).
 */
export function validateAndNormalizeLoginBackgroundUrl(
  value: string | null | undefined,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;

  const trimmed = value.trim();
  if (trimmed === '') return null;

  if (trimmed.startsWith('data:')) {
    const match = DATA_URI_REGEX.exec(trimmed);
    if (!match) {
      throw new BadRequestException(
        "Format d'image non supporté. Utilisez uniquement JPEG, PNG ou WebP.",
      );
    }
    const format = match[1] as 'jpeg' | 'png' | 'webp';
    const base64Payload = match[2];
    const buffer = Buffer.from(base64Payload, 'base64');

    if (buffer.length > LOGIN_BG_MAX_BYTES) {
      const sizeMb = (buffer.length / (1024 * 1024)).toFixed(1);
      throw new BadRequestException(
        `L'image de fond est trop volumineuse (${sizeMb} Mo). Taille maximale autorisée : 4 Mo.`,
      );
    }

    const dims = extractImageDimensions(buffer, format);
    if (!dims) {
      throw new BadRequestException(
        "Le fichier image est corrompu ou ne correspond pas au format déclaré (JPEG, PNG ou WebP).",
      );
    }

    if (dims.width < LOGIN_BG_MIN_WIDTH || dims.height < LOGIN_BG_MIN_HEIGHT) {
      throw new BadRequestException(
        `Dimensions insuffisantes (${dims.width}×${dims.height} px). Minimum requis : ${LOGIN_BG_MIN_WIDTH}×${LOGIN_BG_MIN_HEIGHT} px.`,
      );
    }

    if (dims.width > LOGIN_BG_MAX_WIDTH || dims.height > LOGIN_BG_MAX_HEIGHT) {
      throw new BadRequestException(
        `Dimensions trop élevées (${dims.width}×${dims.height} px). Maximum autorisé : ${LOGIN_BG_MAX_WIDTH}×${LOGIN_BG_MAX_HEIGHT} px.`,
      );
    }

    if (dims.width < dims.height) {
      throw new BadRequestException(
        `Orientation portrait non adaptée (${dims.width}×${dims.height} px). Utilisez une image horizontale (largeur ≥ hauteur).`,
      );
    }

    return trimmed;
  }

  if (trimmed.length > LOGIN_BG_MAX_URL_LENGTH) {
    throw new BadRequestException(
      `L'URL de l'image de fond dépasse ${LOGIN_BG_MAX_URL_LENGTH} caractères.`,
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new BadRequestException(
      "URL d'image de fond invalide. Saisissez une URL HTTP(S) complète ou téléversez une image JPEG, PNG ou WebP.",
    );
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new BadRequestException(
      "Protocole d'URL non autorisé. Utilisez uniquement https:// ou http://.",
    );
  }

  return trimmed;
}
