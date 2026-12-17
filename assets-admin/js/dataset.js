// Public dataset forms share the configured PHP endpoint, including on a static host.
(function () {
    'use strict';
    function endpoint(path) {
        const base = window.YF_DATA_BASE || location.origin + '/';
        return new URL(path.replace(/^\/+/, ''), base).href;
    }
    function withLangPath(address) {
        const url = new URL(address, location.href);
        const lang = String(window.YF_LANG_PATH || '').replace(/^\/+|\/+$/g, '');
        if (lang && /^\/apis\//i.test(url.pathname)) url.pathname = '/' + lang + url.pathname;
        return url.href;
    }
    function field(form, name) {
        let input = form.querySelector('[name="data[' + name + ']"]');
        if (!input) {
            input = document.createElement('input');
            input.type = 'hidden'; input.name = 'data[' + name + ']'; form.appendChild(input);
        }
        return input;
    }
    async function request(url, options) {
        const response = await fetch(withLangPath(url), Object.assign({credentials: 'omit', cache: 'no-store', headers: {'Accept': 'application/json'}}, options));
        const result = await response.json();
        if (!response.ok || result.status !== 'yes') throw new Error(result.message || YFLPS['提交失败']);
        return result;
    }
    function showCaptchaModal(form, id) {
        if (document.getElementById('captchaModal')) return;
        const modal = document.createElement('div');
        modal.id = 'captchaModal';
        modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:99999;display:flex;justify-content:center;align-items:center;padding:15px';
        modal.innerHTML = '<div style="background:white;padding:24px;border-radius:8px;max-width:360px;width:100%">' +
            '<h4 style="margin:0 0 16px">' + YFLPS['请输入验证码'] + '</h4>' +
            '<input id="captchaModalInput" type="text" maxlength="6" autocomplete="off" style="width:100%;padding:10px;margin-bottom:12px">' +
            '<img id="captchaModalImage" alt="" style="height:50px;cursor:pointer;display:block;margin-bottom:12px">' +
            '<p id="captchaModalError" role="alert" style="color:#a91f29"></p>' +
            '<div style="display:flex;gap:10px"><button type="button" id="captchaModalCancel" style="flex:1;padding:10px">' + YFLPS['取消'] + '</button>' +
            '<button type="button" id="captchaModalConfirm" style="flex:1;padding:10px">' + YFLPS['确定'] + '</button></div></div>';
        document.body.appendChild(modal);
        const image = modal.querySelector('#captchaModalImage');
        const input = modal.querySelector('#captchaModalInput');
        const confirm = modal.querySelector('#captchaModalConfirm');
        const error = modal.querySelector('#captchaModalError');
        let challenge = '';
        let loading = false;
        async function refresh() {
            if (loading) return;
            loading = true; confirm.disabled = true; challenge = ''; input.value = ''; error.textContent = '';
            try {
                const result = await request(endpoint('apis/dataset/captcha_challenge?id=' + encodeURIComponent(id)));
                if (!modal.isConnected) return;
                challenge = result.data.challenge_id;
                image.src = result.data.image;
                confirm.disabled = false;
                input.focus();
            } catch (err) { error.textContent = err.message || YFLPS['提交失败']; }
            finally { loading = false; }
        }
        image.alt = YFLPS['点击刷新']; image.title = YFLPS['点击刷新'];
        image.addEventListener('click', refresh);
        modal.querySelector('#captchaModalCancel').addEventListener('click', function () { modal.remove(); });
        function accept() {
            if (!challenge || !input.value.trim() || confirm.disabled) return;
            field(form, 'captcha_code').value = input.value.trim();
            field(form, 'captcha_challenge').value = challenge;
            modal.remove();
            form.dispatchEvent(new Event('submit', {bubbles:true, cancelable:true}));
        }
        confirm.addEventListener('click', accept);
        input.addEventListener('keydown', function (event) { if (event.key === 'Enter') { event.preventDefault(); accept(); } });
        refresh();
    }
    document.addEventListener('submit', async function (event) {
        const form = event.target;
        if (form.tagName !== 'FORM') return;
        const action = form.getAttribute('action');
        let url;
        try { url = new URL(action, location.href); } catch (err) { return; }
        if (!/^\/(?:[^/]+\/)?apis\/dataset\/submit\/?$/i.test(url.pathname)) return;
        const known = [location.origin, new URL(window.YF_DATA_BASE || location.origin).origin, new URL(window.YF_FRONT_BASE || location.origin).origin];
        if (!known.includes(url.origin)) return;
        event.preventDefault(); event.stopImmediatePropagation();
        if (form.dataset.submitting === '1') return;
        const idInput = form.querySelector('[name="id"]');
        const id = idInput ? idInput.value : '';
        const button = form.querySelector('[type="submit"]');
        const disabled = button ? button.disabled : false;
        form.dataset.submitting = '1';
        if (button) button.disabled = true;
        try {
            if (form.dataset.captchaNeed === undefined || form.querySelector('input[type="file"]')) {
                const result = await request(endpoint('apis/dataset/captcha_need?id=' + encodeURIComponent(id)));
                form.dataset.captchaNeed = String(result.data.need);
                const files = Array.from(form.querySelectorAll('input[type="file"]:not(:disabled)'))
                    .flatMap(input => Array.from(input.files || []));
                if (files.length && Number(result.data.attachment_limit) <= 0) throw new Error(YFLPS['此数据集禁止上传附件']);
                if (files.length > Number(result.data.attachment_limit)) throw new Error(YFLPS['附件数量超过数据集允许的上限']);
                const extensions = result.data.attachment_extensions || [];
                if (files.some(file => !extensions.includes(file.name.split('.').pop().toLowerCase()))) {
                    throw new Error(YFLPS['附件类型不在系统允许的文件类型中']);
                }
            }
            if (form.dataset.captchaNeed === '1' && (!field(form, 'captcha_code').value || !field(form, 'captcha_challenge').value)) {
                showCaptchaModal(form, id);
                return;
            }
            // Preserve language-prefixed paths/query parameters, replace only the configured local origin.
            const submit = new URL(endpoint(url.pathname.replace(/^\/+/, '')));
            submit.search = url.search;
            const payload = new FormData(form);
            // PHP may truncate uploads exceeding max_file_uploads. Detect this instead of silently losing files.
            const count = Array.from(payload.values()).filter(value => value instanceof File && value.name !== '').length;
            payload.set('attachment_count', String(count));
            const result = await request(submit.href, {method:'POST', body:payload});
            alert(result.message);
            form.reset();
            delete form.dataset.captchaNeed;
        } catch (err) {
            delete form.dataset.captchaNeed;
            alert(err.message || YFLPS['提交失败']);
        } finally {
            field(form, 'captcha_code').value = '';
            field(form, 'captcha_challenge').value = '';
            delete form.dataset.submitting;
            if (button) button.disabled = disabled;
        }
    }, true);
}());
