/* Compressino: the Images section (list and bulk run) and the Compressino line in the media popup. */
(function () {
	'use strict';
	var C = window.compressinoManage;
	if (!C) { return; }
	var T = C.i18n;

	function post(action, data) {
		var body = new FormData();
		body.append('action', action);
		body.append('nonce', C.nonce);
		Object.keys(data || {}).forEach(function (key) {
			var value = data[key];
			if (Array.isArray(value)) { value.forEach(function (v) { body.append(key + '[]', v); }); }
			else { body.append(key, value); }
		});
		return fetch(C.ajax, { method: 'POST', credentials: 'same-origin', body: body })
			.then(function (r) { return r.json(); })
			.then(function (json) {
				if (!json || !json.success) { throw new Error((json && json.data && json.data.message) || T.failed); }
				if (json.data && json.data.originals) { setOriginals(json.data.originals); }
				return json.data;
			});
	}
	function esc(value) { var d = document.createElement('div'); d.textContent = value == null ? '' : String(value); return d.innerHTML; }
	function size(bytes) {
		if (bytes >= 1048576) { return (bytes / 1048576).toFixed(1) + ' MB'; }
		return Math.max(1, Math.round(bytes / 1024)) + ' KB';
	}
	function fill(text, values) {
		var i = 0;
		return text.replace(/%(\d)\$[sd]|%[sd]/g, function (match, n) { return n ? values[n - 1] : values[i++]; }).replace('%%', '%');
	}

	/* ---------- Fun effects: savings bar, confetti and the live Space saved number. Off with the Fun effects setting, and calm when the browser asks for less motion. ---------- */
	var calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
	var fx = !!C.fx;
	var lively = fx && !calm;
	function tick(el, from, to, ms, format, last) {
		if (!lively) { el.textContent = last; return; }
		var t0 = performance.now();
		(function step(t) {
			var p = Math.min(1, (t - t0) / ms);
			el.textContent = p < 1 ? format(from + (to - from) * (1 - Math.pow(1 - p, 3))) : last;
			if (p < 1) { requestAnimationFrame(step); }
		})(t0);
	}
	function meter(before, after, compact) {
		if (!fx || !before || !after || after >= before) { return null; }
		var pct = Math.round(100 * (before - after) / before);
		var el = document.createElement('div');
		el.className = 'cp-meter';
		// Before and after side by side, so the result reads as a comparison and not as a bar that stopped halfway.
		el.innerHTML = '<div class="cp-meter__line"><span class="cp-meter__label">' + esc(T.meterBefore) + '</span><span class="cp-meter__track"><span class="cp-meter__before"></span></span><span class="cp-meter__size">' + esc(size(before)) + '</span></div>' +
			'<div class="cp-meter__line"><span class="cp-meter__label">' + esc(T.meterAfter) + '</span><span class="cp-meter__track"><span class="cp-meter__fill"></span></span><strong class="cp-meter__size">' + esc(size(after)) + '</strong></div>' +
			'<div class="cp-meter__row"><span class="cp-meter__saved">' + esc(fill(T.meterSaved, [size(before - after)])) + '</span><strong class="cp-meter__pct">-' + pct + '%</strong></div>';
		var bar = el.querySelector('.cp-meter__fill'), label = el.querySelector('.cp-meter__pct');
		var width = Math.max(3, 100 * after / before) + '%';
		if (lively) {
			bar.style.width = '100%';
			requestAnimationFrame(function () { requestAnimationFrame(function () {
				el.classList.add('is-go');
				bar.style.width = width;
				tick(label, 0, pct, 900, function (v) { return '-' + Math.round(v) + '%'; }, '-' + pct + '%');
			}); });
		} else { bar.style.width = width; el.classList.add('is-go'); }
		return el;
	}
	function burst(host, from) {
		if (!lively || !host.animate) { return; }
		var h = host.getBoundingClientRect(), b = from.getBoundingClientRect();
		var x = b.left - h.left + b.width / 2, y = b.top - h.top + b.height / 2;
		for (var i = 0; i < 24; i++) {
			var d = document.createElement('i'), a = Math.random() * 6.283, r = 50 + Math.random() * 90;
			d.className = 'cp-dot cp-dot--' + (i % 4);
			d.style.left = x + 'px'; d.style.top = y + 'px';
			host.appendChild(d);
			d.animate([
				{ transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
				{ transform: 'translate(calc(-50% + ' + Math.cos(a) * r + 'px),calc(-50% + ' + (Math.sin(a) * r + 50) + 'px)) scale(.4)', opacity: 0 }
			], { duration: 700 + Math.random() * 400, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = d.remove.bind(d);
		}
	}
	function clearResult() { var old = document.querySelector('.cp-bulk .cp-meter'); if (old) { old.remove(); } }
	function setStats(s) {
		var saved = document.querySelector('[data-stat="saved"]');
		if (!s || !saved) { return; }
		var from = Number(saved.getAttribute('data-bytes')) || 0;
		saved.setAttribute('data-bytes', s.saved);
		var count = document.querySelector('[data-stat="converted"]'), pct = document.querySelector('[data-stat="percent"]');
		if (count) { count.textContent = s.converted_text; }
		if (pct) { pct.textContent = s.percent_text; }
		if (s.saved > from) { tick(saved, from, s.saved, 900, size, s.saved_human); } else { saved.textContent = s.saved_human; }
	}
	function refreshStats() { post('compressino_stats').then(function (data) { setStats(data.stats); }).catch(function () {}); }

	/* ---------- Estimates: what compressing would give. Worked out on the server, two images at a time. ---------- */
	var estimates = {}, waiting = [], busy = false, listeners = [];
	function estimate(id) {
		id = String(id);
		if (estimates[id]) { notify(estimates[id]); return; }
		if (waiting.indexOf(id) === -1) { waiting.push(id); }
		pump();
	}
	function pump() {
		if (busy || !waiting.length) { return; }
		busy = true;
		var ids = waiting.splice(0, 2);
		post('compressino_estimate', { ids: ids }).then(function (data) {
			data.estimates.forEach(function (e) { estimates[String(e.id)] = e; notify(e); });
		}).catch(function () {
			ids.forEach(function (id) { notify({ id: id, error: T.failed }); });
		}).then(function () { busy = false; pump(); });
	}
	function notify(e) { listeners.forEach(function (fn) { fn(e); }); }

	/* ---------- Re-estimates: what a compressed image becomes at the current quality, from its kept original. ---------- */
	var reestimates = {}, reWaiting = [], reBusy = false, reListeners = [];
	function reestimate(id) {
		id = String(id);
		if (reestimates[id]) { reNotify(reestimates[id]); return; }
		if (reWaiting.indexOf(id) === -1) { reWaiting.push(id); }
		rePump();
	}
	function rePump() {
		if (reBusy || !reWaiting.length) { return; }
		reBusy = true;
		var ids = reWaiting.splice(0, 2);
		post('compressino_reestimate', { ids: ids }).then(function (data) {
			data.estimates.forEach(function (e) { reestimates[String(e.id)] = e; reNotify(e); });
		}).catch(function () {
			ids.forEach(function (id) { var e = { id: id, error: T.failed }; reestimates[String(id)] = e; reNotify(e); });
		}).then(function () { reBusy = false; rePump(); });
	}
	function reNotify(e) { reListeners.forEach(function (fn) { fn(e); }); }

	var page = null;

	/* ---------- Media popup and Edit Media screen ---------- */
	function scanFields() {
		document.querySelectorAll('[data-compressino-estimate]:not([data-asked])').forEach(function (span) {
			span.setAttribute('data-asked', '1');
			estimate(span.getAttribute('data-compressino-estimate'));
		});
	}
	listeners.push(function (e) {
		document.querySelectorAll('[data-compressino-estimate="' + e.id + '"]').forEach(function (span) {
			span.textContent = e.error ? '' : e.text;
			if (!e.error && !e.smaller) {
				var field = span.closest('[data-compressino-field]');
				field.querySelectorAll('.compressino-field__button,.compressino-field__help').forEach(function (el) { el.hidden = true; });
			}
		});
	});
	if (window.MutationObserver) {
		var timer = null;
		new MutationObserver(function () { clearTimeout(timer); timer = setTimeout(scanFields, 150); }).observe(document.body, { childList: true, subtree: true });
	}
	scanFields();

	document.addEventListener('click', function (event) {
		var button = event.target.closest ? event.target.closest('[data-compressino-action]') : null;
		if (!button) { return; }
		event.preventDefault();
		var field = button.closest('[data-compressino-field]');
		var id = button.getAttribute('data-id');
		var restore = button.getAttribute('data-compressino-action') === 'restore';
		var status = field && field.querySelector('[data-compressino-status]');
		button.disabled = true;
		if (status) { status.textContent = restore ? T.restoring : T.compressing; }
		post(restore ? 'compressino_restore' : 'compressino_compress', { ids: [id] }).then(function (data) {
			var result = data.results[0];
			delete estimates[String(id)];
			if (field && result && result.field) {
				var wrap = document.createElement('div');
				wrap.innerHTML = result.field;
				var fresh = wrap.firstElementChild;
				field.replaceWith(fresh);
				if (result.result !== 'done') { fresh.querySelector('[data-compressino-status]').textContent = result.message; }
				else if (!restore) {
					var popupMeter = meter(result.original_size, result.new_size, true), line = fresh.querySelector('.compressino-field__text');
					if (popupMeter && line) { line.insertAdjacentElement('afterend', popupMeter); }
				}
			}
			// Let the media popup show the new file name, size and thumbnail.
			if (result && result.result === 'done' && window.wp && wp.media && wp.media.attachment) {
				var attachment = wp.media.attachment(id);
				var request = attachment && attachment.fetch();
				if (request && request.done) {
					request.done(function () {
						// The Media Library popup does not redraw on a new file by itself.
						var frame = wp.media.frame;
						if (frame && typeof frame.rerender === 'function' && frame.model === attachment) { frame.rerender(attachment); }
					});
				}
			}
			if (page) { page.counts(data.counts); }
		}).catch(function (error) {
			button.disabled = false;
			if (status) { status.textContent = error.message; }
		});
	});

	/* ---------- Clean up originals box ---------- */
	var cleanup = document.querySelector('[data-cleanup]');
	function setOriginals(o) {
		if (!cleanup || !o) { return; }
		cleanup.querySelector('[data-cleanup-count]').textContent = o.count_text;
		cleanup.querySelector('[data-cleanup-size]').textContent = o.size;
		var run = cleanup.querySelector('[data-cleanup-run]');
		if (o.count) { cleanup.hidden = false; run.hidden = false; cleanup.querySelector('[data-cleanup-status]').textContent = ''; }
		else { run.hidden = true; if (!cleanup.querySelector('[data-cleanup-status]').textContent) { cleanup.hidden = true; } }
	}
	if (cleanup) {
		var cleanupRun = cleanup.querySelector('[data-cleanup-run]');
		var cleanupStatus = cleanup.querySelector('[data-cleanup-status]');
		cleanupRun.addEventListener('click', function () {
			if (!window.confirm(cleanupRun.getAttribute('data-confirm'))) { return; }
			cleanupRun.disabled = true;
			cleanupStatus.textContent = T.deleting;
			var body = new FormData();
			body.append('action', 'compressino_delete_originals');
			body.append('nonce', C.nonce);
			fetch(C.ajax, { method: 'POST', credentials: 'same-origin', body: body }).then(function (r) { return r.json(); }).then(function (json) {
				if (!json || !json.success) { throw new Error((json && json.data && json.data.message) || T.failed); }
				cleanupStatus.textContent = json.data.message;
				setOriginals(json.data.originals);
				// Restore buttons in the list are no longer valid.
				if (page && page.reload) { page.reload(); }
			}).catch(function (error) { cleanupStatus.textContent = error.message; }).then(function () { cleanupRun.disabled = false; });
		});
	}

	/* ---------- Images section on the Compressino screen ---------- */
	var root = document.querySelector('[data-compressino-images]');
	if (!root) { return; }

	var list = root.querySelector('[data-list]');
	var empty = root.querySelector('[data-empty]');
	var more = root.querySelector('[data-more]');
	var bulk = root.querySelector('[data-bulk]');
	var bulkText = root.querySelector('[data-bulk-text]');
	var start = root.querySelector('[data-bulk-start]');
	var stop = root.querySelector('[data-bulk-stop]');
	var progress = root.querySelector('[data-bulk-progress]');
	var bar = root.querySelector('[data-bulk-bar]');
	var state = { status: 'uncompressed', offset: 0, counts: {}, running: false, stopping: false, message: '' };
	var rc = root.querySelector('[data-recompress]'), rcText = root.querySelector('[data-recompress-text]'), rcStart = root.querySelector('[data-recompress-start]'), rcStop = root.querySelector('[data-recompress-stop]'), rcProgress = root.querySelector('[data-recompress-progress]'), rcBar = root.querySelector('[data-recompress-bar]');
	state.recompress = 0; state.recompressing = false; state.rcMessage = '';
	var ra = root.querySelector('[data-restoreall]'), raText = root.querySelector('[data-restoreall-text]'), raStart = root.querySelector('[data-restoreall-start]'), raStop = root.querySelector('[data-restoreall-stop]'), raProgress = root.querySelector('[data-restoreall-progress]'), raBar = root.querySelector('[data-restoreall-bar]');
	state.restorable = 0; state.restoring = false; state.raMessage = '';

	/* Column titles per filter. The first title covers the thumbnail and the name. */
	var columns = {
		uncompressed: [T.now, T.webp, T.saving],
		restored: [T.now, T.webp, T.saving],
		compressed: [T.original, T.now, T.savedCol],
		skipped: [T.now, T.reason, '']
	};
	function headHtml() {
		var cols = columns[state.status];
		return '<div class="cp-row cp-row--head" aria-hidden="true"><span class="cp-row__title">' + esc(T.image) + '</span>' +
			cols.map(function (c) { return '<span>' + esc(c) + '</span>'; }).join('') + '<span></span></div>';
	}

	/* Restored images are listed and counted with the ones that are not compressed. */
	function pending() { return (state.counts.uncompressed || 0) + (state.counts.restored || 0); }
	function setCounts(counts) {
		state.counts = counts || state.counts;
		root.querySelectorAll('[data-count]').forEach(function (el) {
			var key = el.getAttribute('data-count'); el.textContent = (key === 'uncompressed' ? pending() : (state.counts[key] || 0)).toLocaleString();
		});
		updateBulk();
	}
	function updateBulk() {
		var left = pending();
		bulk.hidden = state.status !== 'uncompressed' || (!left && !state.running && !state.message);
		start.hidden = state.running || !left;
		stop.hidden = !state.running;
		if (!state.running) { bulkText.textContent = state.message || fill(T.ready, [left]); }
		updateRecompress();
		updateRestoreAll();
	}

	/* Compressed images that were not compressed at the current quality can be compressed again from their kept original. */
	function updateRecompress() {
		if (!rc) { return; }
		var n = state.recompress || 0, working = state.recompressing;
		rc.hidden = !n && !working && !state.rcMessage;
		rcStart.hidden = working || !n;
		rcStop.hidden = !working;
		if (!working) { rcText.textContent = state.rcMessage || summaryText(n); }
	}
	function recompressCount(n) {
		if (typeof n !== 'number') { return; }
		var changed = n !== state.recompress;
		state.recompress = n;
		updateRecompress();
		if (changed) { refreshSummary(); }
	}

	/* "14 images were compressed at quality 80. At 60 they get about 3.2 MB smaller." Worked out from a sample of up to 24 images. */
	state.summary = null;
	function summaryText(n) {
		var s = state.summary, one = n === 1, q, head, done = 0, cur = 0, est = 0, change;
		if (!s || s.count !== n) { return fill(T.recompressReady, [n, C.quality]); }
		if (s.qualities.length) {
			q = s.qualities.length === 1 ? String(s.qualities[0]) : s.qualities.slice(0, -1).join(', ') + ' ' + T.and + ' ' + s.qualities[s.qualities.length - 1];
			head = one ? fill(T.atQualityOne, [q]) : fill(T.atQualityMany, [n, q]);
		} else {
			head = one ? T.atOtherOne : fill(T.atOtherMany, [n]);
		}
		s.sample.forEach(function (id) {
			var e = reestimates[String(id)];
			if (!e) { return; }
			done++;
			if (!e.error) { cur += e.current; est += e.estimate; }
		});
		if (done < s.sample.length) { return head + ' ' + fill(T.reWorking, [s.quality]); }
		if (!cur) { return head; }
		change = s.total - Math.round(s.total * est / cur);
		if (Math.abs(change) < s.total * 0.02) { return head + ' ' + fill(one ? T.reSameOne : T.reSame, [s.quality]); }
		if (change > 0) { return head + ' ' + fill(one ? T.reSmallerOne : T.reSmaller, [s.quality, size(change)]); }
		return head + ' ' + fill(one ? T.reLargerOne : T.reLarger, [s.quality, size(-change)]);
	}
	var summaryRun = 0;
	function refreshSummary() {
		var run = ++summaryRun;
		post('compressino_recompress_summary').then(function (s) {
			if (run !== summaryRun) { return; }
			state.summary = s;
			state.recompress = s.count;
			updateRecompress();
			s.sample.forEach(reestimate);
		}).catch(function () {});
	}
	reListeners.push(function () { if (!state.recompressing) { updateRecompress(); } });

	/* Restore all: every compressed image that still has its original. */
	function updateRestoreAll() {
		if (!ra) { return; }
		var n = state.restorable || 0, working = state.restoring;
		ra.hidden = state.status !== 'compressed' || (!n && !working && !state.raMessage);
		raStart.hidden = working || !n;
		raStop.hidden = !working;
		if (!working) { raText.textContent = state.raMessage || fill(T.restoreReady, [n]); }
	}
	function restorableCount(n) { if (typeof n === 'number') { state.restorable = n; updateRestoreAll(); } }

	function cell(label, html, extra) { return '<div class="cp-row__cell" data-label="' + esc(label) + '"' + (extra || '') + '>' + html + '</div>'; }
	function button(action, text, quiet) { return '<button type="button" class="cp-button' + (quiet ? ' cp-button--quiet' : '') + '" data-row-action="' + action + '">' + esc(text) + '</button>'; }

	function rowHtml(row) {
		var cols = columns[state.status], cells = '', action = '';
		if (row.status === 'compressed') {
			cells = cell(cols[0], esc(size(row.original_size))) + cell(cols[1], esc(size(row.new_size)) + (row.can_recompress ? '<span class="cp-row__next cp-muted" data-reestimate>' + esc(T.estimating) + '</span>' : '')) +
				cell(cols[2], '<strong>' + esc(fill(T.savingFmt, [size(row.original_size - row.new_size), row.saved_percent])) + '</strong>');
			if (row.can_recompress) { action += button('recompress', T.recompress, true); }
				if (row.can_restore) { action += button('restore', T.restore, true); }
		} else if (row.status === 'skipped') {
			cells = cell(cols[0], esc(size(row.file_size))) + cell(cols[1], esc(row.reason || '')) + '<div class="cp-row__cell"></div>';
			action = button('compress', T.again, true);
		} else {
			cells = cell(cols[0], esc(size(row.file_size))) +
				cell(cols[1], '<span class="cp-muted">' + esc(T.estimating) + '</span>', ' data-estimate-webp') +
				cell(cols[2], '', ' data-estimate-saving');
			action = button('compress', T.compress, false);
		}
		return '<div class="cp-row" data-id="' + row.id + '" data-status="' + esc(row.status) + '">' +
			(row.thumb ? '<img class="cp-row__thumb" src="' + esc(row.thumb) + '" alt="" width="48" height="48" loading="lazy">' : '<span class="cp-row__thumb"></span>') +
			'<div class="cp-row__name"><strong>' + esc(row.title || row.filename) + '</strong><span>' + esc(row.filename) + (row.status === 'restored' ? ' · ' + esc(T.restoredTag) : '') + '</span></div>' +
			cells + '<div class="cp-row__action">' + action + '<span class="cp-row__status" role="status" aria-live="polite"></span></div></div>';
	}

	listeners.push(function (e) {
		var row = list.querySelector('.cp-row[data-id="' + e.id + '"]');
		if (!row) { return; }
		var webp = row.querySelector('[data-estimate-webp]'), saving = row.querySelector('[data-estimate-saving]');
		if (!webp) { return; }
		if (e.error) { webp.innerHTML = '<span class="cp-muted">' + esc(T.unknown) + '</span>'; return; }
		if (!e.smaller) {
			webp.innerHTML = '<span class="cp-muted">' + esc(T.notSmaller) + '</span>';
			saving.innerHTML = '<span class="cp-muted">' + esc(T.noSaving) + '</span>';
			var b = row.querySelector('[data-row-action="compress"]');
			if (b) { b.hidden = true; }
			return;
		}
		webp.textContent = fill(T.about, [e.estimate_human]);
		saving.innerHTML = '<strong>' + esc(fill(T.savingFmt, [e.saved_human, e.percent])) + '</strong>';
	});

	function askEstimates() {
		list.querySelectorAll('.cp-row[data-id] [data-estimate-webp]').forEach(function (c) {
			var row = c.closest('.cp-row');
			if (!row.hasAttribute('data-asked')) { row.setAttribute('data-asked', '1'); estimate(row.getAttribute('data-id')); }
		});
		list.querySelectorAll('.cp-row[data-id] [data-reestimate]:not([data-asked])').forEach(function (span) {
			span.setAttribute('data-asked', '1');
			reestimate(span.closest('.cp-row').getAttribute('data-id'));
		});
	}
	reListeners.push(function (e) {
		var row = list.querySelector('.cp-row[data-id="' + e.id + '"]'), span = row && row.querySelector('[data-reestimate]');
		if (!span) { return; }
		span.textContent = e.error ? T.unknown : fill(T.reRow, [e.quality, e.estimate_human]);
	});

	function load(reset) {
		if (reset) { state.offset = 0; waiting.length = 0; }
		more.disabled = true;
		return post('compressino_images', { status: state.status, offset: state.offset }).then(function (data) {
			var html = data.rows.map(rowHtml).join('');
			if (reset) { list.innerHTML = data.total ? headHtml() + html : ''; } else { list.insertAdjacentHTML('beforeend', html); }
			state.offset += data.rows.length;
				state.restorable = data.restorable || 0;
			more.hidden = state.offset >= data.total;
			more.disabled = false;
			empty.hidden = data.total > 0;
			empty.textContent = T.empty[state.status] || '';
			setCounts(data.counts);
			askEstimates();
			if (reset) { refreshSummary(); }
		}).catch(function (error) {
			more.disabled = false;
			empty.hidden = false;
			empty.textContent = error.message;
		});
	}

	root.querySelectorAll('[data-status]').forEach(function (b) {
		if (!b.classList.contains('cp-filter')) { return; }
		b.addEventListener('click', function () {
			if (state.running || state.recompressing || state.restoring) { return; }
			root.querySelectorAll('.cp-filter').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
			state.status = b.getAttribute('data-status');
				state.rcMessage = ''; state.raMessage = '';
			state.message = '';
			clearResult();
			updateBulk();
			load(true);
		});
	});
	more.addEventListener('click', function () { load(false); });

	list.addEventListener('click', function (event) {
		var b = event.target.closest('[data-row-action]');
		if (!b || state.running || state.recompressing || state.restoring) { return; }
		var row = b.closest('[data-id]');
		var kind = b.getAttribute('data-row-action'), restore = kind === 'restore', again = kind === 'recompress', btns = row.querySelectorAll('[data-row-action]');
		var status = row.querySelector('.cp-row__status');
		btns.forEach(function (x) { x.hidden = true; });
		status.textContent = restore ? T.restoring : again ? T.recompressing : T.compressing;
		post(restore ? 'compressino_restore' : again ? 'compressino_recompress' : 'compressino_compress', { ids: [row.getAttribute('data-id')] }).then(function (data) {
			var result = data.results[0];
			delete estimates[String(result.id)];
			delete reestimates[String(result.id)];
			setCounts(data.counts);
			if (again && result.result === 'failed') { status.textContent = result.message; setTimeout(function () { load(true); }, 3500); return; }
			if (result.result === 'failed') { status.textContent = result.message; btns.forEach(function (x) { x.hidden = false; }); return; }
			if (again) {
				// The image stays in the Compressed list, so its row is refreshed in place.
				var fresh = document.createElement('div'), gain2;
				fresh.innerHTML = rowHtml(result.row);
				recompressCount(data.recompress);
				setStats(data.stats);
				gain2 = meter(result.old_size, result.new_size, false);
				if (gain2) {
					row.classList.add('is-celebrating');
					status.textContent = '';
					row.insertBefore(gain2, row.querySelector('.cp-row__action'));
					setTimeout(function () { row.replaceWith(fresh.firstElementChild); }, 3200);
				} else { row.replaceWith(fresh.firstElementChild); }
				return;
			}
			// The image now belongs to another filter, so it leaves this list.
			var leave = function () {
				row.remove();
				state.offset = Math.max(0, state.offset - 1);
				if (!list.querySelector('.cp-row[data-id]')) { load(true); }
			};
			setStats(data.stats);
			recompressCount(data.recompress);
				restorableCount(data.restorable);
				var gain = restore ? null : meter(result.original_size, result.new_size, false);
			if (gain) {
				// With effects on, the savings bar shows in the row for a moment before it leaves.
				row.classList.add('is-celebrating');
				status.textContent = '';
				row.insertBefore(gain, row.querySelector('.cp-row__action'));
				setTimeout(leave, 3200);
			} else { leave(); }
		}).catch(function (error) { status.textContent = error.message; btns.forEach(function (x) { x.hidden = false; }); });
	});

	start.addEventListener('click', function () {
		var total = pending();
		var done = 0, tally = { done: 0, skipped: 0, failed: 0 }, skip = [], before = 0, after = 0;
		clearResult();
		state.running = true; state.stopping = false; state.message = '';
		waiting.length = 0;
		progress.hidden = false; bar.style.width = '0%';
		root.classList.add('is-running');
		updateBulk();
		bulkText.textContent = fill(T.progress, [0, total]);
		function finish(message, celebrate) {
			state.running = false;
			state.message = message;
			root.classList.remove('is-running');
			progress.hidden = true;
			updateBulk();
			load(true);
			refreshStats();
			var gain = tally.done ? meter(before, after, false) : null;
			if (gain) { bulk.appendChild(gain); }
			if (celebrate && tally.done) { burst(bulk, bulk); }
		}
		function next() {
			if (state.stopping) { finish(T.stopped); return; }
			post('compressino_compress', { bulk: 1, skip: skip }).then(function (data) {
				data.results.forEach(function (r) {
					tally[r.result]++;
					if (r.result === 'done') { before += r.original_size || 0; after += r.new_size || 0; }
					if (r.result === 'failed') { skip.push(r.id); }
					delete estimates[String(r.id)];
				});
				done += data.results.length;
				total = Math.max(total, done + data.remaining);
				bar.style.width = (total ? Math.round(100 * done / total) : 100) + '%';
				setCounts(data.counts);
				bulkText.textContent = fill(T.progress, [done, total]);
				if (data.remaining > 0 && data.results.length) { next(); }
				else { finish(fill(T.done, [tally.done, tally.skipped, tally.failed]), true); }
			}).catch(function (error) { finish(error.message); });
		}
		next();
	});
	stop.addEventListener('click', function () { state.stopping = true; stop.disabled = true; setTimeout(function () { stop.disabled = false; }, 1500); });

	if (rc) {
		rcStart.addEventListener('click', function () {
			var total = state.recompress || 0, done = 0, tally = { done: 0, failed: 0 }, skip = [], before = 0, after = 0;
			clearResult();
			state.recompressing = true; state.stopping = false; state.rcMessage = '';
			rcProgress.hidden = false; rcBar.style.width = '0%';
			root.classList.add('is-running');
			updateRecompress();
			rcText.textContent = fill(T.progress, [0, total]);
			function finish(message, celebrate) {
				state.recompressing = false;
				state.rcMessage = message;
				root.classList.remove('is-running');
				rcProgress.hidden = true;
				updateRecompress();
				load(true);
				refreshStats();
				var gain = tally.done ? meter(before, after, false) : null;
				if (gain) { rc.appendChild(gain); }
				if (celebrate && tally.done) { burst(rc, rc); }
			}
			function next() {
				if (state.stopping) { finish(T.stopped); return; }
				post('compressino_recompress', { bulk: 1, skip: skip }).then(function (data) {
					data.results.forEach(function (r) {
						tally[r.result]++;
						delete reestimates[String(r.id)];
						if (r.result === 'done') { before += r.old_size || 0; after += r.new_size || 0; } else { skip.push(r.id); }
					});
					done += data.results.length;
					total = Math.max(total, done + data.remaining);
					rcBar.style.width = (total ? Math.round(100 * done / total) : 100) + '%';
					state.recompress = data.recompress;
					setCounts(data.counts);
					rcText.textContent = fill(T.progress, [done, total]);
					if (data.remaining > 0 && data.results.length) { next(); }
					else { finish(fill(T.recompressDone, [tally.done, tally.failed]), true); }
				}).catch(function (error) { finish(error.message); });
			}
			next();
		});
		rcStop.addEventListener('click', function () { state.stopping = true; rcStop.disabled = true; setTimeout(function () { rcStop.disabled = false; }, 1500); });
	}

	if (ra) {
		raStart.addEventListener('click', function () {
			if (state.running || state.recompressing || state.restoring) { return; }
			if (!window.confirm(raStart.getAttribute('data-confirm'))) { return; }
			var total = state.restorable || 0, done = 0, tally = { done: 0, failed: 0 }, skip = [];
			state.restoring = true; state.stopping = false; state.raMessage = '';
			raProgress.hidden = false; raBar.style.width = '0%';
			root.classList.add('is-running');
			updateRestoreAll();
			raText.textContent = fill(T.restoreProgress, [0, total]);
			function finish(message) {
				state.restoring = false;
				state.raMessage = message;
				root.classList.remove('is-running');
				raProgress.hidden = true;
				updateRestoreAll();
				load(true);
				refreshStats();
			}
			function next() {
				if (state.stopping) { finish(T.stopped); return; }
				post('compressino_restore', { bulk: 1, skip: skip }).then(function (data) {
					data.results.forEach(function (r) {
						tally[r.result]++;
						delete estimates[String(r.id)];
						if (r.result === 'failed') { skip.push(r.id); }
					});
					done += data.results.length;
					total = Math.max(total, done + data.remaining);
					raBar.style.width = (total ? Math.round(100 * done / total) : 100) + '%';
					state.restorable = data.restorable;
					state.recompress = data.recompress;
					setCounts(data.counts);
					setStats(data.stats);
					raText.textContent = fill(T.restoreProgress, [done, total]);
					if (data.remaining > 0 && data.results.length) { next(); }
					else { finish(fill(T.restoreDone, [tally.done, tally.failed])); }
				}).catch(function (error) { finish(error.message); });
			}
			next();
		});
		raStop.addEventListener('click', function () { state.stopping = true; raStop.disabled = true; setTimeout(function () { raStop.disabled = false; }, 1500); });
	}

	page = { counts: setCounts, reload: function () { load(true); } };
	updateBulk();
	load(true);
})();
