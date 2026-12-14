/**
 * 颜色 / 渐变选择器
 * ─────────────────────────────────────────────────────────────────────────
 * 后台「模板自定义参数」的 color / gradient 元素类型、系统设置的同名配置项共用。
 *
 * 两个入口都是「声明式」的：页面（PHP 渲染或 JS 拼串）只吐一个带标记的容器，
 * 组件扫描后自己长出控件。动态渲染的表单（模板参数、参数表新增行）渲染完再调一次
 * fc.colorPicker.init($scope) / fc.gradientPicker.init($scope) 即可，重复调用无副作用。
 *
 *   颜色： <div data-fc-color><input type="hidden" name="x" value="rgba(…)"></div>
 *   颜色（附到已有输入框）： <input type="text" data-fc-color-input value="…">
 *   渐变： <div data-fc-gradient data-enum='{"k":"名称"}'><input type="hidden" name="x" value="k"></div>
 *
 * 值的写法：
 *   - 颜色一律存成 rgba(r, g, b, a)，透明度由用户在「自定义」标签里调，模板直接用即可；
 *   - 渐变存的是枚举的 key，key 可以是 CSS 渐变值（linear-gradient(...)），
 *     也可以是「后台自定义样式」里定义的类名（如 grad-sunset）—— 后者的色块靠
 *     admin.php 注入的那段样式上色，所以后台看到的效果与前台一致。
 *
 * 色板取自 open-color v1.9（https://yeun.github.io/open-color/）。
 */
;(function($){
	'use strict';

	if( !window.fc ) window.fc = {};

	var T = function(s){ return (window.YFLPS && YFLPS[s]) ? YFLPS[s] : s; };
	var esc = function(s){
		return String(s == null ? '' : s)
			.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;').replace(/'/g, '&#39;');
	};

	// ── open-color 调色板：色系 → 0~9 十级色阶 ─────────────────────────
	var PALETTE = {
		gray:   ['#f8f9fa','#f1f3f5','#e9ecef','#dee2e6','#ced4da','#adb5bd','#868e96','#495057','#343a40','#212529'],
		red:    ['#fff5f5','#ffe3e3','#ffc9c9','#ffa8a8','#ff8787','#ff6b6b','#fa5252','#f03e3e','#e03131','#c92a2a'],
		pink:   ['#fff0f6','#ffdeeb','#fcc2d7','#faa2c1','#f783ac','#f06595','#e64980','#d6336c','#c2255c','#a61e4d'],
		grape:  ['#f8f0fc','#f3d9fa','#eebefa','#e599f7','#da77f2','#cc5de8','#be4bdb','#ae3ec9','#9c36b5','#862e9c'],
		violet: ['#f3f0ff','#e5dbff','#d0bfff','#b197fc','#9775fa','#845ef7','#7950f2','#7048e8','#6741d9','#5f3dc4'],
		indigo: ['#edf2ff','#dbe4ff','#bac8ff','#91a7ff','#748ffc','#5c7cfa','#4c6ef5','#4263eb','#3b5bdb','#364fc7'],
		blue:   ['#e7f5ff','#d0ebff','#a5d8ff','#74c0fc','#4dabf7','#339af0','#228be6','#1c7ed6','#1971c2','#1864ab'],
		cyan:   ['#e3fafc','#c5f6fa','#99e9f2','#66d9e8','#3bc9db','#22b8cf','#15aabf','#1098ad','#0c8599','#0b7285'],
		teal:   ['#e6fcf5','#c3fae8','#96f2d7','#63e6be','#38d9a9','#20c997','#12b886','#0ca678','#099268','#087f5b'],
		green:  ['#ebfbee','#d3f9d8','#b2f2bb','#8ce99a','#69db7c','#51cf66','#40c057','#37b24d','#2f9e44','#2b8a3e'],
		lime:   ['#f4fce3','#e9fac8','#d8f5a2','#c0eb75','#a9e34b','#94d82d','#82c91e','#74b816','#66a80f','#5c940d'],
		yellow: ['#fff9db','#fff3bf','#ffec99','#ffe066','#ffd43b','#fcc419','#fab005','#f59f00','#f08c00','#e67700'],
		orange: ['#fff4e6','#ffe8cc','#ffd8a8','#ffc078','#ffa94d','#ff922b','#fd7e14','#f76707','#e8590c','#d9480f']
	};
	var PALETTE_ORDER = ['gray','red','pink','grape','violet','indigo','blue','cyan','teal','green','lime','yellow','orange'];

	var CP = fc.colorPicker = { palette: PALETTE, order: PALETTE_ORDER };

	// ── 颜色值解析 / 格式化 ────────────────────────────────────────────
	function clamp(v, min, max){ v = parseFloat(v); if( isNaN(v) ) v = min; return Math.min(max, Math.max(min, v)); }

	var _probe = null;
	/** 交给浏览器解析（具名颜色、hsl() 等都能认），失败返回 null */
	function cssColorToRgba(str){
		if( !document.body ) return null;
		if( !_probe ){
			_probe = document.createElement('span');
			_probe.style.display = 'none';
			document.body.appendChild(_probe);
		}
		_probe.style.color = '';
		_probe.style.color = str;
		if( !_probe.style.color ) return null;   // 非法值会被浏览器直接丢掉
		var m = String(window.getComputedStyle(_probe).color).match(/rgba?\(([^)]+)\)/i);
		if( !m ) return null;
		var p = m[1].split(/[,\s\/]+/).filter(function(s){ return s !== ''; });
		return {
			r: parseInt(p[0], 10), g: parseInt(p[1], 10), b: parseInt(p[2], 10),
			a: p.length > 3 ? parseFloat(p[3]) : 1, aExplicit: p.length > 3
		};
	}

	/**
	 * 解析任意颜色写法 → {r,g,b,a,aExplicit}；解析不了返回 null
	 * 常见的 #hex / rgb() / rgba() 自己认，其余（具名色、hsl）交给浏览器
	 *
	 * aExplicit = 这个写法自己带了透明度（#rrggbbaa、rgba(…)、rgb(… / 50%)、transparent）。
	 * 不带的写法（#0f0、#00ff00、rgb(0,255,0)、red）解析出来 a 恒为 1，那是补的默认值不是用户的意思——
	 * 粘贴一个 hex 就把已经调好的透明度冲掉，是最容易丢数据的地方，所以这里把两种情况分开。
	 */
	CP.parse = function(str){
		str = String(str == null ? '' : str).trim();
		if( !str ) return null;
		if( /^transparent$/i.test(str) ) return { r:0, g:0, b:0, a:0, aExplicit:true };

		var m = str.match(/^#([0-9a-f]{3,8})$/i);
		if( m ){
			var h = m[1];
			if( h.length === 3 || h.length === 4 ){
				h = h.split('').map(function(c){ return c + c; }).join('');
			}
			if( h.length !== 6 && h.length !== 8 ) return null;
			return {
				r: parseInt(h.substr(0,2), 16),
				g: parseInt(h.substr(2,2), 16),
				b: parseInt(h.substr(4,2), 16),
				a: h.length === 8 ? Math.round(parseInt(h.substr(6,2),16) / 255 * 100) / 100 : 1,
				aExplicit: h.length === 8
			};
		}

		m = str.match(/^rgba?\s*\(([^)]+)\)$/i);
		if( m ){
			var p = m[1].split(/[,\s\/]+/).filter(function(s){ return s !== ''; });
			if( p.length < 3 ) return null;
			var num = function(v){
				v = String(v).trim();
				return v.slice(-1) === '%' ? Math.round(parseFloat(v) / 100 * 255) : parseFloat(v);
			};
			var a = 1;
			if( p.length > 3 ){
				a = String(p[3]).slice(-1) === '%' ? parseFloat(p[3]) / 100 : parseFloat(p[3]);
			}
			return {
				r: clamp(num(p[0]),0,255)|0, g: clamp(num(p[1]),0,255)|0, b: clamp(num(p[2]),0,255)|0,
				a: clamp(a,0,1), aExplicit: p.length > 3
			};
		}

		return cssColorToRgba(str);
	};

	/**
	 * 把一个刚解析出来的颜色并到当前值上：写法没提透明度就沿用当前的
	 * 色板点选与输入框粘贴共用这一条规则
	 */
	function mergeAlpha(c, currentValue){
		if( !c || c.aExplicit ) return c;
		var cur = CP.parse(currentValue);
		if( cur ) c.a = cur.a;
		return c;
	}

	/** {r,g,b,a} → "rgba(r, g, b, a)"（统一口径，模板直接拿去用） */
	CP.format = function(c){
		if( !c ) return '';
		return 'rgba(' + (c.r|0) + ', ' + (c.g|0) + ', ' + (c.b|0) + ', ' + (Math.round(clamp(c.a,0,1) * 100) / 100) + ')';
	};

	/** 任意写法 → rgba() 字符串；认不出来时原样返回（用户可能填的是 CSS 变量） */
	CP.normalize = function(str){
		var c = CP.parse(str);
		return c ? CP.format(c) : String(str == null ? '' : str).trim();
	};

	// ── HSV ⇄ RGB ─────────────────────────────────────────────────────
	function rgbToHsv(c){
		var r = c.r/255, g = c.g/255, b = c.b/255;
		var max = Math.max(r,g,b), min = Math.min(r,g,b), d = max - min;
		var h = 0;
		if( d ){
			if( max === r )      h = ((g - b) / d) % 6;
			else if( max === g ) h = (b - r) / d + 2;
			else                 h = (r - g) / d + 4;
			h *= 60;
			if( h < 0 ) h += 360;
		}
		return { h: h, s: max ? d / max : 0, v: max };
	}
	function hsvToRgb(h, s, v){
		h = (h % 360 + 360) % 360;
		var c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c, r = 0, g = 0, b = 0;
		if( h < 60 )       { r = c; g = x; }
		else if( h < 120 ) { r = x; g = c; }
		else if( h < 180 ) { g = c; b = x; }
		else if( h < 240 ) { g = x; b = c; }
		else if( h < 300 ) { r = x; b = c; }
		else               { r = c; b = x; }
		return { r: Math.round((r+m)*255), g: Math.round((g+m)*255), b: Math.round((b+m)*255) };
	}

	// ── 最近使用（本机浏览器内，方便一套配色反复取用）────────────────
	var RECENT_KEY = 'fc_color_recent';
	function recentGet(){
		try{
			var v = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
			return Array.isArray(v) ? v.slice(0, 12) : [];
		}catch(e){ return []; }
	}
	function recentPush(val){
		if( !val ) return;
		try{
			var list = recentGet().filter(function(v){ return v !== val; });
			list.unshift(val);
			localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 12)));
		}catch(e){}
	}

	// ── 弹出面板 ──────────────────────────────────────────────────────
	var $pop = null, popState = null;

	function buildPop(){
		var palRows = '';
		// 基础色单独一行：白 / 黑 / 全透明，用得最多
		palRows += '<div class="fc-cp-sect">' + esc(T('基础')) + '</div><div class="fc-cp-row">'
			+ '<button type="button" class="fc-cp-cell" data-hex="#ffffff" style="background:#fff" title="white #ffffff"></button>'
			+ '<button type="button" class="fc-cp-cell" data-hex="#000000" style="background:#000" title="black #000000"></button>'
			+ '<button type="button" class="fc-cp-cell" data-hex="transparent" style="background:transparent;outline:1px dashed #adb5bd" title="' + esc(T('透明')) + '"></button>'
			+ '</div>';
		palRows += '<div class="fc-cp-sect">open-color</div>';
		PALETTE_ORDER.forEach(function(name){
			palRows += '<div class="fc-cp-row">' + PALETTE[name].map(function(hex, i){
				return '<button type="button" class="fc-cp-cell" data-hex="' + hex + '" style="background:' + hex + '" title="' + name + '-' + i + ' ' + hex + '"></button>';
			}).join('') + '</div>';
		});

		$pop = $(
			'<div class="fc-cp-pop">' +
				'<ul class="fc-cp-tabs">' +
					'<li><a data-tab="palette" class="active">' + esc(T('色板')) + '</a></li>' +
					'<li><a data-tab="custom">' + esc(T('自定义')) + '</a></li>' +
				'</ul>' +
				'<div class="fc-cp-body">' +
					'<div class="fc-cp-pane" data-pane="palette">' + palRows + '<div class="fc-cp-recent"></div></div>' +
					'<div class="fc-cp-pane" data-pane="custom" style="display:none;">' +
						'<div class="fc-cp-sv"><div class="fc-cp-sv-white"></div><div class="fc-cp-sv-black"></div><span class="fc-cp-sv-dot"></span></div>' +
						'<div class="fc-cp-bar fc-cp-hue"><span class="fc-cp-bar-dot"></span></div>' +
						'<div class="fc-cp-bar fc-cp-alpha"><span class="fc-cp-alpha-fill"></span><span class="fc-cp-bar-dot"></span></div>' +
					'</div>' +
				'</div>' +
				'<div class="fc-cp-foot">' +
					'<span class="fc-cp-preview"><i></i></span>' +
					'<input type="text" class="form-control form-control-sm fc-cp-input" spellcheck="false"' +
						' placeholder="rgba(34, 139, 230, 1)" title="' + esc(T('支持粘贴 rgb 颜色，自动转换成 rgba 格式')) + '">' +
					'<button type="button" class="btn btn-sm btn-outline-secondary fc-cp-ok">' + esc(T('完成')) + '</button>' +
				'</div>' +
			'</div>'
		).appendTo(document.body);

		bindPop();
		return $pop;
	}

	function applyValue(val, fromInput){
		if( !popState ) return;
		popState.value = val;
		syncPop(fromInput);
		if( typeof popState.onPick === 'function' ) popState.onPick(val);
	}

	/** 把 popState.value 铺回面板各处（预览、SV/hue/alpha 指针、输入框、选中态）*/
	function syncPop(skipInput){
		var c = CP.parse(popState.value);
		var hsv = c ? rgbToHsv(c) : { h: 0, s: 0, v: 0 };
		// 纯黑/纯白拖不出色相，保留上一次的 hue，指针才不会每次跳回红色
		if( c && (hsv.s === 0 || hsv.v === 0) && popState.hue != null ) hsv.h = popState.hue;
		popState.hue = hsv.h;

		$pop.find('.fc-cp-preview > i').css('background', c ? CP.format(c) : 'transparent');
		if( !skipInput ) $pop.find('.fc-cp-input').val(popState.value || '');

		var pure = hsvToRgb(hsv.h, 1, 1);
		$pop.find('.fc-cp-sv').css('background', 'rgb(' + pure.r + ',' + pure.g + ',' + pure.b + ')');
		var $sv = $pop.find('.fc-cp-sv');
		$pop.find('.fc-cp-sv-dot').css({ left: (hsv.s * $sv.width()) + 'px', top: ((1 - hsv.v) * $sv.height()) + 'px' });

		var barW = $pop.find('.fc-cp-hue').width();
		$pop.find('.fc-cp-hue .fc-cp-bar-dot').css('left', (hsv.h / 360 * barW) + 'px');
		var solid = c ? 'rgb(' + c.r + ',' + c.g + ',' + c.b + ')' : 'rgb(0,0,0)';
		$pop.find('.fc-cp-alpha-fill').css('background', 'linear-gradient(to right, rgba(0,0,0,0), ' + solid + ')');
		$pop.find('.fc-cp-alpha .fc-cp-bar-dot').css('left', ((c ? c.a : 1) * barW) + 'px');

		var cur = c ? CP.format(c) : '';
		$pop.find('.fc-cp-cell').each(function(){
			var cc = CP.parse($(this).attr('data-hex'));
			$(this).toggleClass('is-active', !!cc && CP.format(cc) === cur);
		});
	}

	function renderRecent(){
		var list = recentGet();
		var html = '';
		if( list.length ){
			html = '<div class="fc-cp-sect">' + esc(T('最近使用')) + '</div><div class="fc-cp-row">'
				+ list.map(function(v){
					return '<button type="button" class="fc-cp-cell fc-cp-recent-cell" data-val="' + esc(v) + '" style="background:' + esc(v) + '" title="' + esc(v) + '"></button>';
				}).join('') + '</div>';
		}
		$pop.find('.fc-cp-recent').html(html);
	}

	function dragBar($bar, handler){
		function move(e){
			var offset = $bar.offset();
			var pageX = (e.touches && e.touches[0] ? e.touches[0].pageX : e.pageX);
			handler(Math.min(1, Math.max(0, (pageX - offset.left) / $bar.outerWidth())));
			e.preventDefault();
		}
		$bar.on('mousedown touchstart', function(e){
			move(e);
			$(document).on('mousemove.fccp touchmove.fccp', move)
				.on('mouseup.fccp touchend.fccp', function(){ $(document).off('.fccp'); });
		});
	}

	function bindPop(){
		$pop.on('click', '.fc-cp-tabs a', function(){
			var tab = $(this).attr('data-tab');
			$pop.find('.fc-cp-tabs a').removeClass('active');
			$(this).addClass('active');
			$pop.find('.fc-cp-pane').each(function(){
				$(this).toggle($(this).attr('data-pane') === tab);
			});
			if( tab === 'custom' ) syncPop();   // 面板宽度要显示出来才量得到，指针位置在这时才算得准
		});

		$pop.on('click', '.fc-cp-cell', function(){
			// 色板只决定颜色本身，已经调好的透明度保留下来（先调透明度再挑颜色是常见顺序）；
			// 「最近使用」的格子存的是完整 rgba，自带透明度，mergeAlpha 不会去动它
			var c = CP.parse($(this).attr('data-val') || $(this).attr('data-hex'));
			if( c ) applyValue(CP.format(mergeAlpha(c, popState.value)));
		});

		// 输入框什么写法都吃：#0f0 / #00ff00 / rgb() / red，一律转成 rgba
		$pop.on('input', '.fc-cp-input', function(){
			var raw = $(this).val().trim();
			if( raw === '' ){ applyValue('', true); return; }
			var c = CP.parse(raw);
			if( c ) applyValue(CP.format(mergeAlpha(c, popState.value)), true);
		});

		// 打字中途不回写输入框（会把光标顶掉、半截的 #00f 也会被当成完整值改掉），
		// 失焦 / 回车时再把框里的内容规范成真正存下去的那个 rgba
		$pop.on('change', '.fc-cp-input', function(){
			if( popState && popState.value ) $(this).val(popState.value);
		});

		$pop.on('click', '.fc-cp-ok', function(){ CP.close(); });

		// SV 面板：横轴饱和度、纵轴明度
		var $sv = $pop.find('.fc-cp-sv');
		function svMove(e){
			var offset = $sv.offset();
			var pageX = (e.touches && e.touches[0] ? e.touches[0].pageX : e.pageX);
			var pageY = (e.touches && e.touches[0] ? e.touches[0].pageY : e.pageY);
			var s = Math.min(1, Math.max(0, (pageX - offset.left) / $sv.outerWidth()));
			var v = 1 - Math.min(1, Math.max(0, (pageY - offset.top) / $sv.outerHeight()));
			var cur = CP.parse(popState.value);
			var rgb = hsvToRgb(popState.hue || 0, s, v);
			rgb.a = cur ? cur.a : 1;
			applyValue(CP.format(rgb));
			e.preventDefault();
		}
		$sv.on('mousedown touchstart', function(e){
			svMove(e);
			$(document).on('mousemove.fccp touchmove.fccp', svMove)
				.on('mouseup.fccp touchend.fccp', function(){ $(document).off('.fccp'); });
		});

		dragBar($pop.find('.fc-cp-hue'), function(ratio){
			var cur = CP.parse(popState.value) || { r:0, g:0, b:0, a:1 };
			var hsv = rgbToHsv(cur);
			popState.hue = ratio * 360;
			var rgb = hsvToRgb(popState.hue, hsv.s || 1, hsv.v || 1);
			rgb.a = cur.a;
			applyValue(CP.format(rgb));
		});

		dragBar($pop.find('.fc-cp-alpha'), function(ratio){
			var cur = CP.parse(popState.value) || { r:0, g:0, b:0, a:1 };
			cur.a = Math.round(ratio * 100) / 100;
			applyValue(CP.format(cur));
		});
	}

	/** 把浮层摆到锚点下方，右边/下边放不下就贴边或翻到上方；锚点没了返回 false */
	function placePop($el, anchor){
		var $a = $(anchor);
		var off = $a.offset();
		if( !off ) return false;
		var top = off.top + $a.outerHeight() + 4;
		var left = off.left;
		var w = $el.outerWidth(), h = $el.outerHeight();
		var $w = $(window);
		if( left + w > $w.scrollLeft() + $w.width() - 8 ) left = Math.max(8, $w.scrollLeft() + $w.width() - w - 8);
		// 下方放不下就翻到锚点上方
		if( top + h > $w.scrollTop() + $w.height() - 8 && off.top - h - 4 > $w.scrollTop() ) top = off.top - h - 4;
		$el.css({ top: top + 'px', left: left + 'px' });
		return true;
	}

	function reposition(){
		if( !popState || !popState.anchor ) return;
		if( ! placePop($pop, popState.anchor) ) CP.close();
	}

	/**
	 * 打开取色面板
	 * @param {Element|jQuery} anchor 面板挂在谁下面
	 * @param {string} value 当前值
	 * @param {function} onPick 每次改动都会调用（实时预览），参数是 rgba 字符串
	 */
	CP.open = function(anchor, value, onPick){
		if( !$pop ) buildPop();
		popState = { anchor: anchor, value: CP.normalize(value), onPick: onPick, hue: null };
		renderRecent();
		$pop.find('.fc-cp-tabs a[data-tab="palette"]').trigger('click');
		syncPop();
		$pop.show();
		reposition();
		setTimeout(function(){
			$(document).on('mousedown.fccpout', function(e){
				if( $pop && !$pop[0].contains(e.target) && !$(anchor)[0].contains(e.target) ) CP.close();
			});
			$(document).on('keydown.fccpout', function(e){ if( e.key === 'Escape' ) CP.close(); });
			$(window).on('scroll.fccpout resize.fccpout', reposition);
		}, 0);
	};

	CP.close = function(){
		if( !$pop ) return;
		if( popState && popState.value ) recentPush(popState.value);
		$pop.hide();
		popState = null;
		$(document).off('.fccpout');
		$(window).off('.fccpout');
	};

	// ── 颜色字段 ──────────────────────────────────────────────────────
	function colorChipHtml(val){
		return '<span class="fc-color-chip"><i style="background:' + esc(val || 'transparent') + ';"></i></span>';
	}

	function refreshColorField($field){
		var val = String($field.find('.fc-color-value').val() || '').trim();
		$field.find('.fc-color-chip > i').css('background', val || 'transparent');
		$field.find('.fc-color-text')
			.text(val || T('未设置'))
			.toggleClass('is-empty', !val);
	}

	/**
	 * 初始化作用域内的颜色控件（幂等）
	 * @param {jQuery|Element} scope 不传则整个文档
	 */
	CP.init = function(scope){
		var $scope = scope ? $(scope) : $(document);

		// 容器模式：<div data-fc-color><input type="hidden" …></div>
		$scope.find('[data-fc-color]').addBack('[data-fc-color]').each(function(){
			var $box = $(this);
			if( $box.attr('data-fc-ready') ) return;
			$box.attr('data-fc-ready', '1').addClass('fc-color-field');
			if( $box.attr('data-compact') ) $box.addClass('is-compact');

			var $input = $box.find('input').first().addClass('fc-color-value');
			var val = String($input.val() || '').trim();
			$box.append(
				'<button type="button" class="fc-color-btn">' + colorChipHtml(val) +
					'<span class="fc-color-text"></span></button>' +
				'<button type="button" class="fc-color-clear" title="' + esc(T('清除')) + '">&times;</button>'
			);
			refreshColorField($box);
		});

		// 附加模式：给已有输入框右侧挂一个取色按钮
		$scope.find('input[data-fc-color-input]').addBack('input[data-fc-color-input]').each(function(){
			var $input = $(this);
			if( $input.attr('data-fc-ready') ) return;
			$input.attr('data-fc-ready', '1');
			$input.wrap('<span class="fc-color-inline"></span>');
			$input.after('<button type="button" class="fc-color-btn fc-color-inline-btn">' + colorChipHtml($input.val()) + '</button>');
			$input.closest('.fc-color-inline').find('.fc-color-chip > i').css('background', String($input.val() || '') || 'transparent');
		});
	};

	$(document)
		.on('click', '.fc-color-field .fc-color-btn', function(){
			var $box = $(this).closest('.fc-color-field');
			var $input = $box.find('.fc-color-value');
			CP.open(this, $input.val(), function(val){
				$input.val(val).trigger('change');
				refreshColorField($box);
			});
		})
		.on('click', '.fc-color-field .fc-color-clear', function(){
			var $box = $(this).closest('.fc-color-field');
			$box.find('.fc-color-value').val('').trigger('change');
			refreshColorField($box);
		})
		.on('click', '.fc-color-inline-btn', function(){
			var $wrap = $(this).closest('.fc-color-inline');
			var $input = $wrap.find('input').first();
			CP.open(this, $input.val(), function(val){
				$input.val(val).trigger('change');
				$wrap.find('.fc-color-chip > i').css('background', val || 'transparent');
			});
		})
		.on('input change', '.fc-color-inline > input', function(){
			$(this).closest('.fc-color-inline').find('.fc-color-chip > i').css('background', String($(this).val() || '') || 'transparent');
		});

	// ── 渐变字段 ──────────────────────────────────────────────────────
	// 交互与颜色一致：一个预览按钮 + 弹层。弹层里列的是这个参数的枚举值，
	// 不提供「在这里现调一个渐变」——渐变属于站点的样式系统，应当先在
	// 「系统设置 → 全局代码 → 后台自定义样式」里定好，再导进枚举给人选，
	// 否则每个页面各调一个，样式散落在数据里，改版时无从收拢。
	var GP = fc.gradientPicker = {};

	/** 是不是一个 CSS 渐变值（相对的另一种写法是「后台自定义样式」里的类名）*/
	GP.isGradientValue = function(v){
		return /(^|,)\s*(repeating-)?(linear|radial|conic)-gradient\s*\(/i.test(String(v || ''));
	};

	/** 值是不是一个纯类名（可以是空格分隔的多个类）*/
	GP.isClassName = function(v){
		return /^[A-Za-z_-][\w-]*(\s+[A-Za-z_-][\w-]*)*$/.test(String(v || '').trim());
	};

	/**
	 * 渐变色块的 HTML：类名交给「后台自定义样式」上色，CSS 值直接写 background
	 * @param {string} val 枚举 key
	 * @param {string} extraCls 附加类名
	 */
	GP.chipHtml = function(val, extraCls){
		val = String(val == null ? '' : val).trim();
		var cls = 'fc-grad-chip' + (extraCls ? ' ' + extraCls : '');
		if( !val ) return '<span class="' + cls + '"></span>';
		if( !GP.isGradientValue(val) && GP.isClassName(val) ){
			return '<span class="' + cls + ' ' + esc(val) + '"></span>';
		}
		return '<span class="' + cls + '" style="background:' + esc(val) + ';"></span>';
	};

	function gradEnums($box){
		var enums = {};
		try{
			var raw = $box.attr('data-enum');
			if( raw ){
				var parsed = JSON.parse(raw);
				if( parsed && typeof parsed === 'object' ) enums = parsed;
			}
		}catch(e){}
		return enums;
	}

	/** 按钮上显示什么：枚举里有名称就用名称，没有就把值本身摆出来 */
	function gradText(val, enums){
		if( !val ) return T('未设置');
		return (enums && enums[val]) ? enums[val] : val;
	}

	// ── 渐变弹层 ──────────────────────────────────────────────────────
	var $gpop = null, gpState = null;

	function buildGPop(){
		$gpop = $(
			'<div class="fc-gp-pop">' +
				'<div class="fc-gp-title">' + esc(T('选择渐变')) + '</div>' +
				'<div class="fc-gp-body"></div>' +
			'</div>'
		).appendTo(document.body);

		$gpop.on('click', '.fc-gp-item', function(){
			var val = $(this).attr('data-val');
			if( gpState && typeof gpState.onPick === 'function' ) gpState.onPick(val);
			GP.close();
		});
		return $gpop;
	}

	function gpRender(){
		var enums = gpState.enums || {};
		var val   = String(gpState.value == null ? '' : gpState.value).trim();
		var keys  = Object.keys(enums);

		if( !keys.length ){
			// 没枚举可选时，与其给个填不明白的输入框，不如把该去哪配置说清楚
			$gpop.find('.fc-gp-body').html(
				'<div class="fc-gp-empty">' +
					'<p>' + esc(T('这个参数还没有可选的渐变。')) + '</p>' +
					'<p>' + esc(T('先到「系统设置 → 全局代码 → 后台自定义样式」写好渐变样式类，')) +
						esc(T('再到该参数的「枚举值」里点「从后台自定义样式导入」。')) + '</p>' +
					'<p class="text-muted">' + esc(T('枚举值也可以直接写渐变，键=linear-gradient(...)，值=显示名称。')) + '</p>' +
				'</div>'
			);
			return;
		}

		var html = '<button type="button" class="fc-gp-item is-none' + (val === '' ? ' is-active' : '') + '" data-val="">'
			+ '<span class="fc-grad-chip"></span><span class="fc-gp-label">' + esc(T('无')) + '</span></button>';
		var matched = (val === '');
		keys.forEach(function(k){
			var active = (String(val) === String(k));
			if( active ) matched = true;
			html += '<button type="button" class="fc-gp-item' + (active ? ' is-active' : '') + '" data-val="' + esc(k) + '" title="' + esc(k) + '">'
				+ GP.chipHtml(k) + '<span class="fc-gp-label">' + esc(enums[k]) + '</span></button>';
		});
		// 存量数据里的值可能已经不在枚举里了（枚举被改过），单独列出来，免得一打开就被换掉
		if( !matched ){
			html += '<button type="button" class="fc-gp-item is-active" data-val="' + esc(val) + '" title="' + esc(val) + '">'
				+ GP.chipHtml(val) + '<span class="fc-gp-label">' + esc(val) + '<small class="d-block text-muted">'
				+ esc(T('当前值，不在枚举里')) + '</small></span></button>';
		}
		$gpop.find('.fc-gp-body').html(html);
	}

	/**
	 * 打开渐变选择面板
	 * @param {Element|jQuery} anchor 面板挂在谁下面
	 * @param {string} value 当前值
	 * @param {object} enums 该参数的枚举 {key: label}
	 * @param {function} onPick 选中回调
	 */
	GP.open = function(anchor, value, enums, onPick){
		if( !$gpop ) buildGPop();
		gpState = { anchor: anchor, value: value, enums: enums || {}, onPick: onPick };
		gpRender();
		$gpop.show();
		placePop($gpop, anchor);
		setTimeout(function(){
			$(document).on('mousedown.fcgpout', function(e){
				if( $gpop && !$gpop[0].contains(e.target) && !$(anchor)[0].contains(e.target) ) GP.close();
			});
			$(document).on('keydown.fcgpout', function(e){ if( e.key === 'Escape' ) GP.close(); });
			$(window).on('scroll.fcgpout resize.fcgpout', function(){
				if( gpState && ! placePop($gpop, gpState.anchor) ) GP.close();
			});
		}, 0);
	};

	GP.close = function(){
		if( !$gpop ) return;
		$gpop.hide();
		gpState = null;
		$(document).off('.fcgpout');
		$(window).off('.fcgpout');
	};

	function refreshGradField($box){
		var val   = String($box.find('.fc-grad-value').val() || '').trim();
		var enums = gradEnums($box);
		$box.find('.fc-grad-chip').first().replaceWith(GP.chipHtml(val));
		$box.find('.fc-grad-text')
			.text(gradText(val, enums))
			.toggleClass('is-empty', !val);
	}

	/** 初始化作用域内的渐变控件（幂等）*/
	GP.init = function(scope){
		var $scope = scope ? $(scope) : $(document);
		$scope.find('[data-fc-gradient]').addBack('[data-fc-gradient]').each(function(){
			var $box = $(this);
			if( $box.attr('data-fc-ready') ) return;
			$box.attr('data-fc-ready', '1').addClass('fc-grad-field');
			$box.find('input').first().addClass('fc-grad-value');
			$box.append(
				'<button type="button" class="fc-grad-btn">' + GP.chipHtml('') + '<span class="fc-grad-text"></span></button>' +
				'<button type="button" class="fc-grad-clear" title="' + esc(T('清除')) + '">&times;</button>'
			);
			refreshGradField($box);
		});
	};

	$(document)
		.on('click', '.fc-grad-field .fc-grad-btn', function(){
			var $box = $(this).closest('.fc-grad-field');
			var $input = $box.find('.fc-grad-value');
			GP.open(this, $input.val(), gradEnums($box), function(val){
				$input.val(val).trigger('change');
				refreshGradField($box);
			});
		})
		.on('click', '.fc-grad-field .fc-grad-clear', function(){
			var $box = $(this).closest('.fc-grad-field');
			$box.find('.fc-grad-value').val('').trigger('change');
			refreshGradField($box);
		});

	// 静态页面（系统设置等）上的控件在这里一次性初始化；
	// 动态渲染的表单由渲染方自己再调一次
	$(function(){
		CP.init(document);
		GP.init(document);
	});

})(jQuery);
