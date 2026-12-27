# CoCImage website

Static Astro + TypeScript catalog. No React, backend, database or runtime asset proxy.

## Local development

From the repository root, using Node.js 24 LTS:

    npm --prefix site install
    npm --prefix site run dev
    npm --prefix site run build
    npm --prefix site run verify

The build reads the root manifest and checks the existing asset files on disk for exact sizes. Only HTML, CSS, JS and lightweight SVG branding are deployed. Game artwork, original files and the repository ZIP are requested from GitHub directly.

## Vercel

Import WinslayS/CoCImage. Keep the Root Directory at the **repository root**; vercel.json sets the install and build commands and the output directory to site/dist. Select Node.js 24 if needed. No adapter or server functions are required. The Hobby plan is for non-commercial use; confirm your eligibility.

Set SITE_URL to the final public origin (for example https://your-project.vercel.app), or leave it unset to use Vercel's production URL environment variable (fallback: https://cocimage.vercel.app). Rebuild after setting the production domain. Submit /sitemap.xml to Search Console. Preview deployments are marked noindex when VERCEL_ENV is available.

## Downloads

The full ZIP is GitHub's source archive, including code, manifest, originals and optimized variants. Downloads supports selected assets across categories, search results and category combinations, exact sizes (64/128/256/512/1024 px) with automatic closest-available fallback, originals, full-size WebP and all variants. ZIP limits: 650 files and 64 MB; large exports can be split into batches or obtained from GitHub. JSON and relative path exports are available. The JSON index includes measured source and variant quality metadata. It does not create partial archives when downloads fail. No files are proxied through Vercel. GitHub Raw is not an unlimited production CDN; consumers should self-host downloaded images.

## Maintenance

No automatic asset update or release workflow is introduced. The local `python scripts/optimize_native.py` migration creates native-size WebP without downloading upstream files. Run `python scripts/extend_quality_formats.py` after reviewed asset imports to refresh quality metadata and add eligible 1024 px variants; use `--check` to verify. The legacy upstream synchronization must not be run until manually reviewed overrides are protected. The site is built against the checked-out manifest; when assets change, rebuild the site. Stable asset IDs determine public asset URLs.

The site's source is distinct from the original Supercell artwork. Review the applicable fan content policy before public redistribution.

## Brand assets

`site/public/brand/mark.svg` is the approved shield mark used in the shared header. `site/public/favicon.svg` mirrors it for browser tabs. The SVGs use the fixed brand colors #CDE894 and #202A16. Keep the existing interface theme tokens independent of the mark.

- `stacked-dark.svg` / `stacked-light.svg`: mark, wordmark and subtitle for dark/light backgrounds.
- `horizontal-dark.svg` / `horizontal-light.svg`: compact wordmark for dark/light backgrounds.

All variants have transparent backgrounds; wordmark letters are vector outlines. These are project branding files, not game artwork, and are not part of the asset manifest or sync pipeline. The header uses accessible HTML text and a decorative SVG image rather than embedding a redundant wordmark image. Raster exports should be kept outside the deployed public directory.
