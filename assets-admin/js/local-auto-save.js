/**
 * 浏览器本地自动保存功能
 * https://localforage.github.io/localForage
 * 父元素存在`local-auto-save`类时启用自动保存子元素里所有的输入内容到`localForage`（支持 IndexedDB/WebSQL/localStorage 自动降级），刷新页面后自动恢复输入内容
 * 自动以元素的`name`或`id`属性作为保存的键，优先使用`name`
 * 内容会在用户输入后1秒钟自动保存，避免频繁保存造成性能问题
 * 支持的元素包括：input, textarea, select, contenteditable元素
 * 使用时只需在需要自动保存的父元素上添加`local-auto-save`类即可，无需额外配置
 * 如果某个元素不需要自动保存，可以在该元素上添加`not-auto-save`类来排除
 * 依赖：需要先引入 localForage 库 (https://cdn.jsdelivr.net/npm/localforage@1.10.0/dist/localforage.min.js)
 * 例如：
 * <div class="local-auto-save">
 *   <input type="text" name="username" />
 *   <textarea id="bio"></textarea>
 *   <input type="text" name="token" class="not-auto-save" />  <!-- 此元素不会自动保存 -->
 * </div>
 */

(function() {
    'use strict';
    
    // 检查 localForage 是否已加载
    if (typeof localforage === 'undefined') {
        console.error('LocalAutoSave: 需要先引入 localForage 库');
        return;
    }
    
    // 存储键前缀
    const STORAGE_PREFIX = 'local_auto_save_';
    
    // 防抖延迟时间（毫秒）
    const DEBOUNCE_DELAY = 1000;
    
    // 存储所有防抖定时器
    const debounceTimers = new Map();
    
    /**
     * 获取当前页面路径标识（去除查询参数和hash）
     */
    function getPagePath() {
        return window.location.pathname;
    }
    
    /**
     * 获取当前页面的存储键前缀
     */
    function getPagePrefix() {
        return STORAGE_PREFIX + getPagePath() + ':';
    }
    
    /**
     * 获取元素的存储键名（包含页面路径，避免不同页面同名字段冲突）
     */
    function getStorageKey(element) {
        const key = element.name || element.id;
        if (!key) {
            console.warn('LocalAutoSave: 元素缺少 name 或 id 属性，无法保存', element);
            return null;
        }
        return getPagePrefix() + key;
    }
    
    /**
     * 获取元素的值
     */
    function getElementValue(element) {
        if (element.type === 'checkbox') {
            return element.checked;
        } else if (element.type === 'radio') {
            const name = element.name;
            const checked = document.querySelector(`input[name="${name}"]:checked`);
            return checked ? checked.value : null;
        } else if (element.hasAttribute('contenteditable')) {
            return element.innerHTML;
        } else {
            return element.value;
        }
    }
    
    /**
     * 设置元素的值
     */
    function setElementValue(element, value) {
        if (value === null || value === undefined) return;
        
        if (element.type === 'checkbox') {
            element.checked = value === true || value === 'true';
        } else if (element.type === 'radio') {
            if (element.value === value) {
                element.checked = true;
            }
        } else if (element.hasAttribute('contenteditable')) {
            element.innerHTML = value;
        } else {
            element.value = value;
        }
    }
    
    /**
     * 保存元素值到 localForage
     */
    async function saveValue(element) {
        const key = getStorageKey(element);
        if (!key) return;
        
        const value = getElementValue(element);
        
        try {
            await localforage.setItem(key, value);
        } catch (error) {
            console.error('LocalAutoSave: 保存失败', error);
        }
    }
    
    /**
     * 从 localForage 加载元素值
     */
    async function loadValue(element) {
        const key = getStorageKey(element);
        if (!key) return;
        
        try {
            const value = await localforage.getItem(key);
            if (value !== null) {
                setElementValue(element, value);
            }
        } catch (error) {
            console.error('LocalAutoSave: 加载失败', error);
        }
    }
    
    /**
     * 防抖保存
     */
    function debounceSave(element) {
        // 跳过带有 not-auto-save 类的元素
        if (element.classList.contains('not-auto-save')) return;
        const key = getStorageKey(element);
        if (!key) return;
        
        // 清除之前的定时器
        if (debounceTimers.has(key)) {
            clearTimeout(debounceTimers.get(key));
        }
        
        // 设置新的定时器
        const timer = setTimeout(() => {
            saveValue(element);
            debounceTimers.delete(key);
        }, DEBOUNCE_DELAY);
        
        debounceTimers.set(key, timer);
    }
    
    /**
     * 初始化元素的自动保存功能
     */
    async function initElement(element) {
        // 跳过带有 not-auto-save 类的元素
        if (element.classList.contains('not-auto-save')) return;
        // 跳过没有 name 或 id 的元素
        if (!element.name && !element.id) return;
        
        // 加载保存的值
        await loadValue(element);
        
        // 监听输入事件
        const eventType = element.hasAttribute('contenteditable') ? 'input' : 'change';
        element.addEventListener('input', () => debounceSave(element));
        element.addEventListener(eventType, () => debounceSave(element));
        
        // 对于 radio 按钮，需要监听所有同名的按钮
        if (element.type === 'radio') {
            const name = element.name;
            const radios = document.querySelectorAll(`input[type="radio"][name="${name}"]`);
            radios.forEach(radio => {
                if (radio !== element) {
                    radio.addEventListener('change', () => debounceSave(element));
                }
            });
        }
    }
    
    /**
     * 初始化容器内的所有可保存元素
     */
    async function initContainer(container) {
        // 查找所有可保存的元素
        const selectors = [
            'input[name]:not([type="password"]):not([type="file"])',
            'input[id]:not([type="password"]):not([type="file"])',
            'textarea[name]',
            'textarea[id]',
            'select[name]',
            'select[id]',
            '[contenteditable][id]',
            '[contenteditable][name]'
        ];
        
        const elements = container.querySelectorAll(selectors.join(','));
        // 并行加载所有元素的值
        await Promise.all(Array.from(elements).map(element => initElement(element)));
        
        // 如果容器是 form 或在 form 内，监听表单提交事件，提交时自动清除当前页面的自动保存数据
        const form = container.tagName === 'FORM' ? container : container.closest('form');
        if (form && !form._localAutoSaveBound) {
            form._localAutoSaveBound = true;
            form.addEventListener('submit', function() {
                clearPageSaved();
            });
        }
    }
    
    /**
     * 清除指定键名的保存数据（当前页面范围）
     */
    async function clearSaved(nameOrId) {
        const key = getPagePrefix() + nameOrId;
        try {
            await localforage.removeItem(key);
            return true;
        } catch (error) {
            console.error('LocalAutoSave: 清除失败', error);
            return false;
        }
    }
    
    /**
     * 清除所有自动保存的数据（所有页面）
     */
    async function clearAll() {
        try {
            const keys = await localforage.keys();
            const removePromises = keys
                .filter(key => key.startsWith(STORAGE_PREFIX))
                .map(key => localforage.removeItem(key));
            await Promise.all(removePromises);
            return true;
        } catch (error) {
            console.error('LocalAutoSave: 清除所有失败', error);
            return false;
        }
    }
    
    /**
     * 仅清除当前页面的自动保存数据
     */
    async function clearPageSaved() {
        try {
            const prefix = getPagePrefix();
            const keys = await localforage.keys();
            const removePromises = keys
                .filter(key => key.startsWith(prefix))
                .map(key => localforage.removeItem(key));
            await Promise.all(removePromises);
            return true;
        } catch (error) {
            console.error('LocalAutoSave: 清除当前页面数据失败', error);
            return false;
        }
    }
    
    /**
     * 初始化所有标记了 local-auto-save 类的容器
     */
    async function init() {
        const containers = document.querySelectorAll('.local-auto-save');
        // 并行初始化所有容器
        await Promise.all(Array.from(containers).map(container => initContainer(container)));
    }
    
    // 暴露全局 API
    window.LocalAutoSave = {
        init: init,
        initContainer: initContainer,
        clearSaved: clearSaved,
        clearPageSaved: clearPageSaved,
        clearAll: clearAll
    };
    
    // DOM 加载完成后自动初始化
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
    
})();



