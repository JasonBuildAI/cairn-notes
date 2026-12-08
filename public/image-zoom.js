(function () {
	var overlay = null;
	var closeButton = null;
	var overlayImage = null;
	var hint = null;

	function ensureOverlay() {
		if (overlay) return;
		overlay = document.createElement('div');
		overlay.className = 'image-zoom-overlay';
		overlay.setAttribute('role', 'dialog');
		overlay.setAttribute('aria-modal', 'true');
		overlay.setAttribute('aria-label', '查看大图');

		closeButton = document.createElement('button');
		closeButton.type = 'button';
		closeButton.className = 'image-zoom-close';
		closeButton.setAttribute('aria-label', '关闭大图');
		closeButton.textContent = '×';

		overlayImage = document.createElement('img');
		overlayImage.decoding = 'async';

		hint = document.createElement('div');
		hint.className = 'image-zoom-hint';
		hint.textContent = '左右滑动查看完整图片';

		overlay.appendChild(closeButton);
		overlay.appendChild(overlayImage);
		overlay.appendChild(hint);
		document.body.appendChild(overlay);

		closeButton.addEventListener('click', close);
		overlay.addEventListener('click', function (event) {
			if (event.target === overlay) close();
		});
		document.addEventListener('keydown', function (event) {
			if (event.key === 'Escape') close();
		});
	}

	function open(src, alt) {
		ensureOverlay();
		overlayImage.src = src;
		overlayImage.alt = alt || '';
		overlay.style.display = 'block';
		document.body.style.overflow = 'hidden';
		closeButton.focus();
	}

	function close() {
		if (!overlay || overlay.style.display === 'none') return;
		overlay.style.display = 'none';
		overlayImage.removeAttribute('src');
		document.body.style.overflow = '';
	}

	function imageFrom(target) {
		if (!target || !target.closest) return null;
		var image = target.closest('.sl-markdown-content img');
		if (!image || image.closest('.image-zoom-overlay')) return null;
		return image;
	}

	document.addEventListener('click', function (event) {
		var image = imageFrom(event.target);
		if (!image) return;
		event.preventDefault();
		open(image.currentSrc || image.src, image.alt);
	});

	document.addEventListener('keydown', function (event) {
		if (event.key !== 'Enter' && event.key !== ' ') return;
		var image = imageFrom(event.target);
		if (!image) return;
		event.preventDefault();
		open(image.currentSrc || image.src, image.alt);
	});

	function markImages() {
		var images = document.querySelectorAll('.sl-markdown-content img');
		for (var i = 0; i < images.length; i += 1) {
			var image = images[i];
			if (image.closest('.image-zoom-overlay')) continue;
			image.setAttribute('role', 'button');
			image.setAttribute('tabindex', '0');
			image.setAttribute('aria-label', (image.alt || '正文配图') + '，点击查看大图');
		}
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', markImages);
	} else {
		markImages();
	}
})();
