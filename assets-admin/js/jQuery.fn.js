/**
 * jQuery 工具函数 - HTML 和 JSON 工具
 */
(function($) {
  // 扩展 jQuery 本身（静态方法）
  $.extend({
    /**
     * HTML编码：将字符串转换为HTML实体
     * @param {string} str - 要编码的字符串
     * @return {string} 编码后的HTML字符串
     */
    htmlEncode: function(str) {
      if (typeof str !== 'string') return str;
      try {
        return $('<div/>').text(str).html();
      } catch (e) {
        console.error('htmlEncode error:', e);
        return str;
      }
    },

    /**
     * HTML解码：将HTML实体转换回字符串
     * @param {string} str - 要解码的字符串
     * @return {string} 解码后的字符串
     */
    htmlDecode: function(str) {
      if (typeof str !== 'string') return str;
      try {
        return $('<div/>').html(str).text();
      } catch (e) {
        console.error('htmlDecode error:', e);
        return str;
      }
    },

    /**
     * 获取JSONView格式化后的HTML
     * @param {Object|string} jsonData - JSON数据或JSON字符串
     * @param {Object} options - JSONView选项
     * @return {string} 格式化后的HTML
     */
    getJSONViewHTML: function(jsonData, options) {
      // 检查JSONView插件是否可用
      if (typeof $.fn.JSONView !== 'function') {
        console.warn('JSONView plugin not loaded');
        // 返回基本的JSON格式化
        if (typeof jsonData === 'string') {
          try {
            jsonData = JSON.parse(jsonData);
          } catch (e) {
            return '<pre>' + $.htmlEncode(jsonData) + '</pre>';
          }
        }
        return '<pre>' + $.htmlEncode(JSON.stringify(jsonData, null, 2)) + '</pre>';
      }

      try {
        const $temp = $('<div>');
        $temp.JSONView(jsonData, options || {});
        return $temp.html();
      } catch (e) {
        console.error('getJSONViewHTML error:', e);
        return '<pre>Error formatting JSON</pre>';
      }
    },

    /**
     * 安全地设置JSONView内容到元素
     * @param {Object|string} jsonData - JSON数据或JSON字符串
     * @param {Object} options - JSONView选项
     */
    setJSONView: function(selector, jsonData, options) {
      const html = $.getJSONViewHTML(jsonData, options);
      $(selector).html(html);
    }
  });
})(jQuery);