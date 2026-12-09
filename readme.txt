=== Compressino ===
Contributors: rinodeboer
Tags: webp, image compression, compress images, optimize images, media library
Requires at least: 6.4
Tested up to: 7.1
Requires PHP: 7.4
Stable tag: 1.9.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Turn PNG and JPG images into smaller WebP files on your own server. Free, with bulk compression and restore. No external service, no upsells.

== Description ==

Compressino turns your PNG and JPG images into WebP, a smaller image format that every modern browser supports.

Everything happens on your own server. Your images are never sent to an external service, and there is no account, no API key, no pro version and no monthly limit.

**At upload**

* Every PNG and JPG you upload is converted to WebP on your server, from the Media Library, the block editor or any other route that uses the normal WordPress upload.
* WordPress builds all thumbnails from the WebP file, so every size is WebP too.
* Large images still get the normal WordPress "-scaled" version, also as WebP.
* The original is kept, so every image can be restored.

**For images you already have**

* A Compressino line in the Media Library popup and on the Edit Media screen shows the current size, the expected WebP size, and a Compress or Restore button.
* Compress all images that are not compressed yet in one go, with a progress bar and a Stop button.
* Changed the quality? Compress images again from the kept original, so the quality does not drop twice.
* When an existing image is compressed or restored, Compressino looks for the old file names in post content, post and term meta and options, and swaps them for the new ones.

**Safe to try**

* Originals are kept in wp-content/compressino-backups (you can turn this off), so you can restore any image, one by one or all at once.
* Happy with the result? Delete the kept originals with one click to free up space.
* Images that WebP would not make smaller, and animated PNG and WebP files, are left as they are.
* Images that are already WebP are left alone by default.

**Quality you choose**

Pick the quality from 1 to 100 (60 by default). A side-by-side preview shows the original and the compressed version, with a bundled sample photo or any image you choose from your Media Library.

**For AI agents**

On WordPress 6.9 and newer, Compressino registers abilities through the WordPress Abilities API, so an AI agent (for example through an MCP adapter) can read the status, list images, compress, restore and delete originals. Only administrators can use them.

**Why it is free**

I tried a lot of compression plugins. Almost all of them keep asking you to upgrade, make bulk compression paid and send your images to their servers. Compression does not need any of that: your own server can make WebP images itself. Compressino uses no external server, so it costs nothing to run, and that is why it stays completely free.

== Installation ==

1. Install and activate Compressino.
2. Go to Compressino in the admin menu and choose your image quality.
3. New PNG and JPG uploads are now converted to WebP. To compress the images you already have, use Compress all in the Images section.

Your server needs Imagick or GD with WebP support. The Compressino screen shows which image engine is used, and a notice appears if WebP is not available.

== Frequently Asked Questions ==

= Are my images sent to an external service? =

No. Compressino converts images with the image library on your own server. It makes no outside requests.

= Can I undo a compression? =

Yes, as long as Keep originals is on (the default). Click Restore original in the Media Library, or Restore all on the Compressino screen.

= What happens to the links to my images? =

The file name changes from .jpg or .png to .webp. Places that use the image from the Media Library, such as featured images and image blocks, keep working. When you compress or restore an image that already exists, Compressino also swaps the old file names in post content, post and term meta and options. Image URLs written in theme files or on other websites are not changed.

= Does Compressino limit upload sizes or change the shape of my images? =

No. Images keep their width, height and aspect ratio. WordPress's own handling of very large images (the -scaled copy) works as usual.

= What happens when I delete the plugin? =

Your settings, the Compressino information on each image and the kept originals in wp-content/compressino-backups stay in place, so installing Compressino again picks up where it left off. If you want to remove everything, first use Restore all or Delete originals, then delete the wp-content/compressino-backups folder.

= Who can use Compressino? =

The settings, the Images section, the Media Library buttons and the abilities are for administrators (users with the manage_options capability). Uploads from every user are compressed.

= Can developers change what Compressino does? =

Yes. Filters: `compressino_server_convert` (return false to leave a file alone) and `compressino_fun_effects`. Actions: `compressino_converted`, `compressino_before_restore`, `compressino_restored`, `compressino_originals_deleted` and `compressino_links_updated`.

== Changelog ==

= 1.9.0 =
* First release on WordPress.org.

== Credits ==

The sample photo in the quality preview is "Pomeranian" by Justin Alvarado from the WordPress.org Photo Directory, released under CC0.
