CLIENTOS WEBSITE ASSET PACK

START HERE
Extract the complete folder, then open index.html in a browser. It is an offline
asset browser: no installation, server, remote fonts, or remote scripts are needed.
Artwork and icon files are separate, with relative links that work from this folder.
The gallery stays readable without JavaScript; search and backdrop controls use it.

CONTENTS
12 main PNG artwork files + 53 SVG icons + 53 PNG icons = 118 image files.
The 53 PNG icons are transparent 512 x 512 companions to the SVG symbols.

BACKGROUND ARTWORK (opaque)
backgrounds/home-emerald-glow.png
  Homepage hero, behind the headline and product preview.
backgrounds/auth-ambient-background.png
  Sign-in introduction panel.
backgrounds/signup-mountain-forest.png
  Sign-up introduction panel, with the landscape beneath the headline area.
backgrounds/footer-emerald-waves.png
  Public-page footer and closing call-to-action sections.

FOREGROUND ARTWORK (transparent)
foregrounds/auth-orbit-overlay.png
  Above the sign-in background and behind its feature cards.
foregrounds/home-product-preview.png
  Homepage marketing illustration. Application UI should remain live components.

BRAND (transparent)
brand/clientos-symbol.png
  Header, sidebar, mobile navigation, and favicon source.
brand/clientos-wordmark.png
  Public header, authentication panels, and footer.

CATALOG OBJECTS (transparent)
catalog/catalog-document-stack.png
catalog/catalog-laptop.png
catalog/catalog-desk-organizer.png
catalog/catalog-shipping-container.png
  Respectively: document extraction, software automation, desk accessories, trading.

INTERFACE ICONS
icons/*.svg
icons/png/*.png
icons/icon-manifest.json
  Original 24 x 24 SVG geometry, 1.8px rounded stroke, no background.
  Default color: #ADBC9F. Inline SVG uses currentColor for CSS recoloring.
  Each SVG includes an accessible title. Decorative icons inside named controls
  should be aria-hidden to avoid announcing the same label twice.

MANIFESTS
asset-manifest.json: measured image dimensions, alpha information, and asset roles.
image-prompts.json: the artwork-generation prompts for this pack.
icons/icon-manifest.json: icon identifiers, file paths, placements, and validation.

PROVIDER LOGOS
providers/provider-manifest.json
providers/README.txt
  These files contain 11 official provider source entries, not downloaded logos.
  Zero provider-logo image files are included, and they are not part of the
  118-image count. Obtain those marks from the official sources when implementing
  provider-branded screens. Their presence in a design does not indicate a live
  or available integration.

PLACEMENT NOTES
Keep headings, fields, buttons, statuses, tables, and charts as live interface
elements. Use the background and foreground artwork for decoration and marketing.
The gallery's Dark / Checker / Light controls help inspect transparency; they do
not alter the source files. Open an image preview to inspect its full resolution.
Keep folder names and relative paths together when moving or sharing this pack.
