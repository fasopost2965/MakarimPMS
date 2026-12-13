export const DEFAULT_LOGIN_BACKGROUND_URL =
  'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQUM6RVBBuoY--zTvLaCwGfcVypxFjAfFP4XBXLxZD2Qn2clqF9LfttZEZX&s=10';

export const LOGIN_BG_ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const LOGIN_BG_MAX_SIZE_MB = 4;
export const LOGIN_BG_MAX_SIZE_BYTES = LOGIN_BG_MAX_SIZE_MB * 1024 * 1024;
export const LOGIN_BG_MIN_WIDTH = 800;
export const LOGIN_BG_MIN_HEIGHT = 500;
export const LOGIN_BG_MAX_WIDTH = 6000;
export const LOGIN_BG_MAX_HEIGHT = 4000;

export type LoginBgFileValidationResult =
  | { ok: true; dataUrl: string; width: number; height: number }
  | { ok: false; error: string };

export type LoginBgUrlValidationResult =
  { ok: true; normalized: string } | { ok: false; error: string };

export function validateLoginBackgroundDimensions(
  width: number,
  height: number,
): string | null {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return "Impossible de lire les dimensions de l'image.";
  }
  if (width < LOGIN_BG_MIN_WIDTH || height < LOGIN_BG_MIN_HEIGHT) {
    return `Dimensions insuffisantes (${width}×${height} px). Minimum requis : ${LOGIN_BG_MIN_WIDTH}×${LOGIN_BG_MIN_HEIGHT} px.`;
  }
  if (width > LOGIN_BG_MAX_WIDTH || height > LOGIN_BG_MAX_HEIGHT) {
    return `Dimensions trop élevées (${width}×${height} px). Maximum autorisé : ${LOGIN_BG_MAX_WIDTH}×${LOGIN_BG_MAX_HEIGHT} px.`;
  }
  if (width < height) {
    return `Orientation portrait non adaptée (${width}×${height} px). Utilisez une image horizontale (largeur ≥ hauteur).`;
  }
  return null;
}

export function validateLoginBackgroundUrlInput(
  rawUrl: string,
): LoginBgUrlValidationResult {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'Veuillez saisir une URL d’image valide.' };
  }
  if (trimmed.length > 2048) {
    return {
      ok: false,
      error: "L'URL dépasse la longueur maximale autorisée (2048 caractères).",
    };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error:
        'URL invalide. Utilisez une adresse complète commençant par https:// ou http://.',
    };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      ok: false,
      error: 'Seuls les protocoles https:// et http:// sont autorisés.',
    };
  }
  return { ok: true, normalized: trimmed };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Impossible de lire le fichier image.'));
      }
    };
    reader.onerror = () =>
      reject(new Error('Erreur lors de la lecture du fichier image.'));
    reader.readAsDataURL(file);
  });
}

function loadImageDimensions(
  src: string,
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      reject(
        new Error(
          "Impossible de décoder l'image. Vérifiez que le fichier est un JPEG, PNG ou WebP valide.",
        ),
      );
    };
    img.src = src;
  });
}

export async function validateLoginBackgroundFile(
  file: File,
  measureImage: (
    src: string,
  ) => Promise<{ width: number; height: number }> = loadImageDimensions,
): Promise<LoginBgFileValidationResult> {
  if (
    !LOGIN_BG_ALLOWED_MIME_TYPES.includes(
      file.type as (typeof LOGIN_BG_ALLOWED_MIME_TYPES)[number],
    )
  ) {
    const label = file.type || 'inconnu';
    return {
      ok: false,
      error: `Format non supporté (${label}). Formats acceptés : JPEG, PNG ou WebP.`,
    };
  }

  if (file.size > LOGIN_BG_MAX_SIZE_BYTES) {
    const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      error: `Image trop volumineuse (${sizeMb} Mo). Taille maximale autorisée : ${LOGIN_BG_MAX_SIZE_MB} Mo.`,
    };
  }

  try {
    const dataUrl = await readFileAsDataUrl(file);
    const { width, height } = await measureImage(dataUrl);
    const dimError = validateLoginBackgroundDimensions(width, height);
    if (dimError) {
      return { ok: false, error: dimError };
    }
    return { ok: true, dataUrl, width, height };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Impossible de valider l'image sélectionnée.",
    };
  }
}
