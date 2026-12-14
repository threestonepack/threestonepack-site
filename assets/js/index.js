document.addEventListener('DOMContentLoaded', function () {

    function collectImageData(container, groupName) {
        var imageList = [];
        var imageElements = container.getElementsByTagName('img');
        var index;
        var imageElement;

        for (index = 0; index < imageElements.length; index++) {
            imageElement = imageElements[index];

            if (groupName && imageElement.getAttribute('data-group') !== groupName) {
                continue;
            }

            imageList.push({
                src: imageElement.getAttribute('src') || '',
                alt: imageElement.getAttribute('alt') || '',
                className: imageElement.getAttribute('class') || '',
                referrerPolicy: imageElement.getAttribute('referrerpolicy') || ''
            });
        }

        return imageList;
    }

    function preloadImages(imageList) {
        var index;
        var preloadImage;

        for (index = 1; index < imageList.length; index++) {
            preloadImage = document.createElement('img');
            preloadImage.src = imageList[index].src;
        }
    }

    function createSlideElement(imageData) {
        var slideElement = document.createElement('span');
        var slideImage = document.createElement('img');

        slideElement.className = 'market-card-slide';
        slideImage.setAttribute('src', imageData.src);
        slideImage.setAttribute('alt', imageData.alt);
        slideImage.setAttribute('class', imageData.className);

        if (imageData.referrerPolicy) {
            slideImage.setAttribute('referrerpolicy', imageData.referrerPolicy);
        }

        slideElement.appendChild(slideImage);
        return slideElement;
    }

    /* ============================================================
       证书/合作伙伴卡:无缝匀速滚动(marquee)
       两组相同内容首尾相接,滚满一组宽度即归零,视觉无缝;
       鼠标悬停 → 原地暂停,移开 → 继续
       ============================================================ */
    function bindMarqueeSlider(card) {
        var imageList = collectImageData(card);

        if (!imageList.length) {
            return;
        }

        var speed = 60; /* 滚动速度:像素/秒,调这里 */
        var trackElement = document.createElement('span');
        var groupA;
        var groupB;
        var offset = 0;
        var paused = false;
        var lastTime = null;

        trackElement.className = 'cp-marquee-track';

        function buildGroup() {
            var group = document.createElement('span');
            var index;

            group.className = 'cp-marquee-group';

            for (index = 0; index < imageList.length; index++) {
                group.appendChild(createSlideElement(imageList[index]).firstChild);
            }

            return group;
        }

        groupA = buildGroup();
        groupB = buildGroup();
        trackElement.appendChild(groupA);
        trackElement.appendChild(groupB);

        card.innerHTML = '';
        card.appendChild(trackElement);

        /* 内容不足一屏时补拷贝,保证滚动过程中不露白 */
        function ensureFill() {
            var guard = 0;
            var index;

            while (groupA.offsetWidth > 0 && groupA.offsetWidth < card.offsetWidth && guard < 10) {
                for (index = 0; index < imageList.length; index++) {
                    groupA.appendChild(createSlideElement(imageList[index]).firstChild);
                    groupB.appendChild(createSlideElement(imageList[index]).firstChild);
                }
                guard++;
            }
        }

        function tick(now) {
            var half;
            var dt;

            if (lastTime === null) {
                lastTime = now;
            }

            dt = (now - lastTime) / 1000;
            lastTime = now;

            /* 切走标签页再回来时 dt 会很大,丢弃这一帧避免跳跃 */
            if (dt > 0.5) {
                dt = 0;
            }

            if (!paused) {
                offset += speed * dt;
                half = groupA.offsetWidth;

                if (half > 0 && offset >= half) {
                    offset -= half;
                }

                trackElement.style.transform = 'translateX(-' + offset + 'px)';
            }

            window.requestAnimationFrame(tick);
        }

        card.addEventListener('mouseenter', function () { paused = true; });
        card.addEventListener('mouseleave', function () { paused = false; });

        ensureFill();
        window.addEventListener('load', ensureFill); /* 图片加载完成后宽度才准确 */
        window.requestAnimationFrame(tick);
    }

    /* ============================================================
       Markets 卡:悬停时播放,播到最后一张停住,移开复位
       (单图时复制一帧,悬停期间无限循环)
       ============================================================ */
    function bindHoverSlider(cardImage) {
        var imageList = collectImageData(cardImage);
        var trackElement;
        var timer = null;
        var currentIndex = 0;
        var delay = 1200;
        var index;

        if (imageList.length === 0) {
            return;
        }

        var isSingleLoop = imageList.length === 1;
        if (isSingleLoop) {
            imageList.push(imageList[0]);
        }

        preloadImages(imageList);

        trackElement = document.createElement('span');
        trackElement.className = 'market-card-track';

        for (index = 0; index < imageList.length; index++) {
            trackElement.appendChild(createSlideElement(imageList[index]));
        }

        cardImage.innerHTML = '';
        cardImage.appendChild(trackElement);

        function clearPlayTimer() {
            if (timer) {
                window.clearTimeout(timer);
                timer = null;
            }
        }

        function showImage(nextIndex) {
            currentIndex = nextIndex;
            trackElement.style.transform = 'translateX(-' + (currentIndex * 100) + '%)';
        }

        function playNext() {
            if (currentIndex >= imageList.length - 1) {
                if (!isSingleLoop) {
                    clearPlayTimer();
                    return;
                }

                trackElement.style.transition = 'none';
                showImage(0);
                void trackElement.offsetWidth;
                trackElement.style.transition = '';
            }

            showImage(currentIndex + 1);

            if (isSingleLoop || currentIndex < imageList.length - 1) {
                timer = window.setTimeout(playNext, delay);
            }
        }

        cardImage.addEventListener('mouseenter', function () {
            clearPlayTimer();

            if (currentIndex < imageList.length - 1) {
                playNext();
            }
        });

        cardImage.addEventListener('mouseleave', function () {
            clearPlayTimer();
            showImage(0);
        });
    }

    Array.prototype.forEach.call(
        document.querySelectorAll('.markets-section .market-card-image'),
        bindHoverSlider
    );

    Array.prototype.forEach.call(
        document.querySelectorAll('.story-cp-slider'),
        bindMarqueeSlider
    );
});
