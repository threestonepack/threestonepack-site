(function () {
    'use strict';

    // 脚本被重复引入时不重复初始化（老模板可能手写了 script 标签）
    if (window.__yfLanguageInited) return;
    window.__yfLanguageInited = true;

    var MOBILE_MAX = 768;
    var DRAG_THRESHOLD = 4; // px，小于此位移视为点击而非拖动

    // 同页可以有多个语言栏实例（如桌面导航一处、移动菜单一处）。
    // 优先用 data-yf-language 选取；兼容未升级模板里手写的组件结构
    function roots() {
        var list = document.querySelectorAll('[data-yf-language], .yf-language-switch');
        return Array.prototype.slice.call(list);
    }

    function isMobile() {
        return window.innerWidth < MOBILE_MAX;
    }

    // 是否为真正支持鼠标悬停的设备
    // 触摸设备不能走 hover 逻辑：tap 子菜单项时浏览器会先派发 mouseout，
    // 菜单在 click 生效前就被隐藏，导致点不中菜单项
    var supportsHover = !!(window.matchMedia
        && window.matchMedia('(hover: hover) and (pointer: fine)').matches);

    function menuOf(root) {
        return root.querySelector('.yf-dropdown-menu');
    }

    function buttonOf(root) {
        return root.querySelector('.yf-btn');
    }

    function open(root) {
        var menu = menuOf(root), btn = buttonOf(root);
        if (menu) menu.classList.add('show');
        if (btn) btn.setAttribute('aria-expanded', 'true');
    }

    function close(root) {
        var menu = menuOf(root), btn = buttonOf(root);
        if (menu) menu.classList.remove('show');
        if (btn) btn.setAttribute('aria-expanded', 'false');
    }

    function closeAll(except) {
        roots().forEach(function (root) {
            if (root !== except) close(root);
        });
    }

    // 标记当前语言：按 pathname 做最长前缀匹配。
    // 不比较完整 URL —— href 是服务端生成的绝对地址，站点走 HTTPS 时
    // 协议不一致会导致永远失配，当前语言标不出来
    function markCurrent(root) {
        var items = root.querySelectorAll('.yf-dropdown-item');
        var path = location.pathname;
        if (path.charAt(path.length - 1) !== '/') path += '/';

        var best = null, bestLen = -1;
        Array.prototype.forEach.call(items, function (item) {
            // 用 <a> 元素自带的 pathname，浏览器已按 base 解析好
            var p = item.pathname || '/';
            if (p.charAt(p.length - 1) !== '/') p += '/';
            if (path.indexOf(p) === 0 && p.length > bestLen) {
                bestLen = p.length;
                best = item;
            }
        });
        if (!best) return;

        best.classList.add('yf-current');
        best.setAttribute('aria-current', 'true');

        // 同步按钮上的国旗与语言名
        var btn = buttonOf(root);
        if (!btn) return;
        var srcImg = best.querySelector('img');
        var btnImg = btn.querySelector('img');
        if (srcImg && btnImg) {
            btnImg.src = srcImg.getAttribute('src');
            btnImg.alt = srcImg.getAttribute('alt') || '';
        }
        var srcTxt = best.querySelector('span');
        var btnTxt = btn.querySelector('span');
        if (srcTxt && btnTxt) btnTxt.textContent = srcTxt.textContent;
    }

    function initOne(root) {
        if (root.__yfInited) return;
        root.__yfInited = true;

        var menu = menuOf(root), btn = buttonOf(root);
        if (!menu || !btn) return;

        // 只有一种语言时不展示
        if (menu.querySelectorAll('.yf-dropdown-item').length <= 1) return;

        // 用 class 控制显隐而非行内 style：行内样式优先级过高，
        // 模板想把语言栏改成 inline-flex 嵌进导航栏时得用 !important 对抗
        root.classList.add('yf-ready');

        markCurrent(root);

        function onButtonClick(e) {
            e.preventDefault();
            e.stopPropagation();
            if (menu.classList.contains('show')) {
                close(root);
            } else {
                closeAll(root); // 同页其它实例先收起
                open(root);
            }
        }

        function enableHoverMode() {
            // 必须用 mouseenter/mouseleave 而非 mouseover/mouseout，
            // 后者会冒泡，鼠标从按钮移到菜单项时会误触发隐藏，导致菜单闪烁
            root.addEventListener('mouseenter', onEnter);
            root.addEventListener('mouseleave', onLeave);
        }

        function enableClickMode() {
            root.removeEventListener('mouseenter', onEnter);
            root.removeEventListener('mouseleave', onLeave);
            btn.removeEventListener('click', onButtonClick);
            btn.addEventListener('click', onButtonClick);
        }

        function onEnter() { open(root); }
        function onLeave() { close(root); }

        // 展开方式：桌面悬停 / 触摸点击
        //
        // 不能只按 matchMedia 二选一绑定：Windows 触控本、部分安卓平板，以及接了
        // 鼠标的触摸设备，都会报告 (hover: hover) and (pointer: fine)，此时只绑了
        // hover 而没有 click —— 手指点按既触发不了 hover 也没有 click 监听，
        // 按钮完全打不开。这里改为运行时探测：先按媒体查询给出初始方式，
        // 一旦发生真实触摸，立即切换到点击模式。
        if (supportsHover) {
            enableHoverMode();
            window.addEventListener('touchstart', enableClickMode, { once: true, passive: true });
        } else {
            enableClickMode();
        }

        btn.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') close(root);
        });

        initDrag(root);
    }

    // 拖动：仅对浮动（position:fixed）实例启用，且需超过位移阈值。
    // 被模板嵌入导航栏的实例是 position:static，写 left/top 无意义，
    // 却仍会把坐标存进 localStorage 污染浮动实例的位置
    function initDrag(root) {
        if (typeof getComputedStyle !== 'function') return;
        if (getComputedStyle(root).position !== 'fixed') return;
        // 触摸设备上 tap 会派发合成的 mousedown/mouseup，把移动端坐标写进
        // localStorage，污染桌面端恢复的位置
        if (!supportsHover) return;

        root.classList.add('yf-draggable');

        var pending = false, dragging = false;
        var startX = 0, startY = 0, initX = 0, initY = 0;

        root.addEventListener('mousedown', function (e) {
            if (e.button !== 0) return;
            pending = true;
            startX = e.clientX;
            startY = e.clientY;
            var rect = root.getBoundingClientRect();
            initX = rect.left;
            initY = rect.top;
        });

        document.addEventListener('mousemove', function (e) {
            if (!pending) return;
            var dx = e.clientX - startX;
            var dy = e.clientY - startY;
            // 点击时的轻微手抖不应被判定为拖动
            if (!dragging && Math.abs(dx) + Math.abs(dy) < DRAG_THRESHOLD) return;
            dragging = true;
            root.style.left = (initX + dx) + 'px';
            root.style.top = (initY + dy) + 'px';
            root.style.right = 'auto';
        });

        document.addEventListener('mouseup', function () {
            if (!pending) return;
            pending = false;
            if (!dragging) return; // 只是点击，不写位置
            dragging = false;
            var rect = root.getBoundingClientRect();
            try {
                localStorage.setItem('languageSwitchPosition',
                    JSON.stringify({ top: rect.top, left: rect.left }));
            } catch (err) { /* 隐私模式下 localStorage 可能不可写 */ }
        });

        // 恢复位置：窄屏下保存的坐标必然错位，不恢复
        if (isMobile()) return;
        var saved = null;
        try {
            saved = JSON.parse(localStorage.getItem('languageSwitchPosition'));
        } catch (err) { saved = null; }
        if (saved && typeof saved.top === 'number') {
            root.style.top = saved.top + 'px';
            root.style.left = saved.left + 'px';
            root.style.right = 'auto';
        }
    }

    function initAll() {
        roots().forEach(initOne);
    }

    // 点击组件外部收起全部下拉
    document.addEventListener('click', function (e) {
        var node = e.target;
        while (node && node !== document) {
            if (node.hasAttribute
                && (node.hasAttribute('data-yf-language')
                    || (node.classList && node.classList.contains('yf-language-switch')))) {
                return;
            }
            node = node.parentNode;
        }
        closeAll(null);
    });

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeAll(null);
    });

    // 脚本可能由后台注入或带 defer，执行时机不定，两种情况都要能初始化
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initAll);
    } else {
        initAll();
    }

    // 供动态插入语言栏的场景手动调用
    window.yfLanguageInit = initAll;
})();
