/**
 * Compressino settings screen: the quality slider with a live preview.
 *
 * The preview compresses the image in the browser with its own WebP encoder, so moving the slider
 * shows the result at once. The real compression always happens on the server.
 */
(() => {
	'use strict';

	/* ---------- Settings screen: quality slider with a live preview ---------- */

	const size = ( bytes ) => ( bytes >= 1048576 ? ( bytes / 1048576 ).toFixed( 1 ) + ' MB' : Math.max( 1, Math.round( bytes / 1024 ) ) + ' KB' );

	const setupQuality = () => {
		const box = document.querySelector( '.cp-quality' );
		if ( ! box ) {
			return;
		}
		const data = JSON.parse( box.dataset.preview || '{}' );
		const labels = data.labels || {};
		// The bundled sample photo comes first. Choose image opens the Media Library for one of the site's own images.
		let current = 'sample';
		const range = box.querySelector( '#cp-quality' );
		const output = box.querySelector( '#cp-quality-value' );
		const note = box.querySelector( '#cp-quality-note' );
		const preview = box.querySelector( '.cp-preview' );
		const message = box.querySelector( '[data-preview-message]' );
		const originalImage = box.querySelector( '[data-original]' );
		const compressedImage = box.querySelector( '[data-compressed]' );
		const originalSize = box.querySelector( '[data-original-size]' );
		const newSize = box.querySelector( '[data-new-size]' );
		const name = box.querySelector( '[data-preview-name]' );
		const choose = box.querySelector( '[data-preview-choose]' );
		let source = null;
		let bitmap = null;
		let urls = [];
		let timer = 0;
		let run = 0;
		let frame = null;
		// Zoom applies to both sides, so they always show the same detail. 50% by default.
		const zoomLevels = [ 0.25, 0.5, 1, 2 ];
		let zoom = 1;
		const zoomOut = box.querySelector( '[data-zoom-out]' );
		const zoomIn = box.querySelector( '[data-zoom-in]' );
		const zoomValue = box.querySelector( '[data-zoom-value]' );
		const applyZoom = () => {
			const scale = zoomLevels[ zoom ];
			if ( bitmap ) {
				[ originalImage, compressedImage ].forEach( ( image ) => { image.style.width = Math.round( bitmap.width * scale ) + 'px'; } );
			}
			zoomValue.textContent = Math.round( scale * 100 ) + '%';
			zoomOut.disabled = 0 === zoom;
			zoomIn.disabled = zoomLevels.length - 1 === zoom;
		};
		zoomOut.addEventListener( 'click', () => { zoom = Math.max( 0, zoom - 1 ); applyZoom(); } );
		zoomIn.addEventListener( 'click', () => { zoom = Math.min( zoomLevels.length - 1, zoom + 1 ); applyZoom(); } );

		const describe = () => {
			const quality = Number( range.value );
			const band = ( data.bands || [] ).find( ( item ) => quality >= item[ 0 ] );
			output.textContent = quality + ' / 100';
			note.textContent = band ? band[ 1 ] : '';
			range.style.setProperty( '--cp-fill', ( ( quality - 1 ) / 99 ) * 100 + '%' );
		};
		const show = ( image, blob, slot ) => {
			if ( urls[ slot ] ) {
				URL.revokeObjectURL( urls[ slot ] );
			}
			urls[ slot ] = URL.createObjectURL( blob );
			image.src = urls[ slot ];
		};
		const encode = async () => {
			if ( ! bitmap ) {
				return;
			}
			const current = ++run;
			const canvas = document.createElement( 'canvas' );
			canvas.width = bitmap.width;
			canvas.height = bitmap.height;
			canvas.getContext( '2d' ).drawImage( bitmap, 0, 0 );
			const blob = await new Promise( ( resolve ) => canvas.toBlob( resolve, 'image/webp', Number( range.value ) / 100 ) );
			canvas.width = 0;
			canvas.height = 0;
			if ( current !== run ) {
				return;
			}
			if ( ! blob || 'image/webp' !== blob.type ) {
				preview.hidden = true;
				return;
			}
			show( compressedImage, blob, 1 );
			const saved = Math.round( ( 1 - blob.size / source.size ) * 100 );
			newSize.textContent = size( blob.size ) + ( saved > 0 ? ', ' + labels.smaller.replace( '%s', saved ).replace( '%%', '%' ) : '' );
		};
		const say = ( text ) => {
			message.textContent = text || '';
			message.hidden = ! text;
		};
		const load = async ( id ) => {
			const sample = 'sample' === id;
			const response = await fetch( data.url + '?action=compressino_preview&id=' + ( sample ? 'sample' : Number( id ) ) + '&_ajax_nonce=' + data.nonce, { credentials: 'same-origin' } );
			if ( ! response.ok ) {
				throw new Error( 'preview' );
			}
			current = id;
			say( '' );
			source = await response.blob();
			if ( bitmap && bitmap.close ) {
				bitmap.close();
			}
			bitmap = await createImageBitmap( source, { imageOrientation: 'from-image' } );
			show( originalImage, source, 0 );
			applyZoom();
			originalSize.textContent = size( source.size );
			name.textContent = sample ? labels.sample : decodeURIComponent( response.headers.get( 'X-Compressino-Name' ) || '' );
			preview.hidden = false;
			await encode();
		};
		// Keeps the image that was showing, so a failed choice never leaves an empty preview.
		const fail = () => {
			say( labels.none );
		};
		const openLibrary = () => {
			if ( ! window.wp || ! wp.media ) {
				return;
			}
			if ( ! frame ) {
				frame = wp.media( {
					title: labels.title,
					button: { text: labels.button },
					library: { type: [ 'image/jpeg', 'image/png', 'image/webp' ] },
					multiple: false,
				} );
				// Always start on the Media Library tab, whatever tab was used last.
				frame.on( 'open', () => frame.content.mode( 'browse' ) );
				frame.on( 'select', () => {
					const chosen = frame.state().get( 'selection' ).first();
					if ( chosen && chosen.id !== current ) {
						load( chosen.id ).catch( fail );
					}
				} );
			}
			frame.open();
		};

		range.addEventListener( 'input', () => {
			say( '' );
			describe();
			window.clearTimeout( timer );
			timer = window.setTimeout( encode, 250 );
		} );
		choose.addEventListener( 'click', openLibrary );
		describe();
		if ( ! window.createImageBitmap ) {
			return;
		}
		load( 'sample' ).catch( () => {
			preview.hidden = true;
		} );
	};

	document.addEventListener( 'DOMContentLoaded', setupQuality );
})();
