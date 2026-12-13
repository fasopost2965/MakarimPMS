# Charte Graphique & Direction Artistique : Icône Application PMS

**Projet :** Hôtel Makarim Tétouan (3 Étoiles) — Property Management System (PMS)  
**Objectif :** Conception d'une icône d'application 3D moderne pour raccourci bureau (Windows / macOS / Web App), inspirée des standards ergonomiques d'applications professionnelles (type Google Chrome, Firefox, suites logicielles).

> [!IMPORTANT]
> **Règles strictes d'usage et séparation de l'identité visuelle (document de référence uniquement) :**
> 1. **Ne pas remplacer le logo officiel :** ce document ne remplace en aucun cas le logo officiel de l'Hôtel Makarim déjà intégré dans l'application.
> 2. **Périmètre exclusif (Favicon & Icône d'application) :** les icônes 3D décrites ci-dessous servent **exclusivement** de **favicon** et d'**icône d'application** (raccourci bureau / PWA). Les fichiers images correspondants seront fournis ultérieurement lors de leur intégration dédiée.
> 3. **Interdiction sur les documents générés / imprimables :** ne **jamais** utiliser ces icônes 3D sur les documents imprimables ou générés par le PMS (factures, reçus, avoirs, fiches de police DGSN, rapports, en-têtes PDF, etc.), qui doivent impérativement conserver le **logo officiel plat d'origine**.

---

## 1. Concept et Direction Artistique
L'objectif est de moderniser l'identité visuelle historique de l'**Hôtel Makarim Tétouan** tout en conservant son prestige, son ancrage local (la colombe blanche de Tétouan) et sa lisibilité, même en taille réduite sur un bureau d'ordinateur.

* **Style visuel :** Skeuomorphisme moderne / 3D Tactile (*Soft 3D*). Utilisation de reliefs subtils, d'ombres portées douces et de textures nobles (métal brossé, porcelaine/nacre, verre poli) pour donner du poids et de la crédibilité au logiciel de gestion.
* **Fidélité à la marque :** Conservation intégrale de l'architecture du logo original (l'arche ornementale, la colombe en plein vol, la typographie à empattement et les 3 étoiles).

---

## 2. Palette Chromatique
L'association du bleu profond et de l'or évoque le sérieux, la confiance (essentiels pour un outil de gestion hôtelier) et l'hospitalité marocaine.

| Rôle | Couleur | Code HEX | Texture / Rendu 3D |
| :--- | :--- | :--- | :--- |
| **Fond principal** | Bleu Nuit Royal | `#162B54` | Dégradé radial subtil vers `#0D1B38`, finition mate satinée ou verre poli. |
| **Accents & Typographie** | Or Champagne / Laiton | `#D4AF37` | Métal brossé avec reflets spéculaires (`#F3E5AB`) et ombres chaudes (`#8A6D1C`). |
| **Symbole central** | Blanc Nacré | `#F8F9FA` | Finition porcelaine/perle avec léger ombrage gris-bleuté (`#CBD5E1`) pour le volume. |

---

## 3. Anatomie et Composition de l'Icône

### A. Le Conteneur (Forme)
Deux variantes ont été développées pour s'adapter aux différents environnements :
1. **Variante "Squircle" (Carré aux coins arrondis) :** Format standard des systèmes d'exploitation modernes (macOS, Windows 11, iOS). Offre une surface maximale pour le texte et une intégration harmonieuse aux côtés d'autres icônes de bureau.
2. **Variante "Médaillon" (Circulaire) :** Inspirée des icônes classiques (type Chrome/Firefox) avec un effet dôme en verre (*glossy*) et un cerclage métallique doré, renforçant l'aspect "sceau officiel" de l'hôtel.

### B. L'Emblème (Colombe & Arche)
* **La Colombe :** Placée au centre supérieur, elle est traitée en relief blanc nacré pour créer un contraste fort avec le fond bleu nuit, garantissant une reconnaissance immédiate au premier coup d'œil.
* **L'Arche et les Arabesques :** Finement extrudées en or métallique, elles encadrent la colombe et rappellent l'architecture traditionnelle de Tétouan sans alourdir la lecture.

### C. La Typographie et les Étoiles
* **Police :** Typographie *Serif* (à empattement) classique, fidèle au logo d'origine, rendue en lettres dorées extrudées avec une légère ombre portée pour détacher le texte du fond.
* **Hiérarchie :**
  * `HOTEL MAKARIM` (Corps principal, centré)
  * `TETOUAN` (Corps secondaire, centré)
  * `★★★` (Trois étoiles dorées en relief à la base, équilibrant la composition).

---

## 4. Spécifications Techniques pour le Déploiement

Pour un rendu optimal sur tous les écrans (écrans standards et écrans Retina / 4K), l'icône choisie doit être déclinée aux formats suivants :

* **Format Windows (`.ico`) :** Contenant les résolutions multiples : `16x16`, `32x32`, `48x48`, `64x64`, et `256x256` pixels.
* **Format macOS (`.icns`) :** Résolutions allant de `16x16` à `1024x1024` pixels.
* **Format Web / PWA (`.png` / `.svg`) :** `192x192` px et `512x512` px avec fond transparent autour du conteneur (squircle ou cercle).
* **Zone de sécurité (Padding) :** Maintenir une marge transparente d'environ **8 % à 10 %** autour de la forme principale afin que l'ombre portée ne soit pas coupée par le système d'exploitation.
