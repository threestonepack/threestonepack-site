/**
 * 图标选择器
 * ─────────────────────────────────────────────────────────────────────────
 * 支持 Font Awesome / Bootstrap Icons / Remix Icon / Phosphor / Tabler Icons /
 * Lucide / Boxicons，以及任何「单类名 + ::before 出字形」的 webfont 图标库
 * （Heroicons 只给 SVG、Material Icons 靠连字，都不是这个路数，读不出来）。
 *
 * 图标名不打包在代码里，全部从【当前页面已经加载的样式表】里现扫：
 * 遍历 document.styleSheets（含 @import 链），把 `content:"\f0xx"` / `--fa:"\f0xx"`
 * 的单类选择器按类名前缀归到对应图标库。后台自己就引了 Font Awesome，那条 <link>
 * 是同源的，直接读 cssRules 即可，所以默认这条路径【一个网络请求都不发】。
 *
 * 只有遇到跨域样式表时才回退到 fetch：用户在「系统设置 → 全局代码 → 后台自定义样式」
 * 里 @import 的 CDN 样式，cssRules 会被同源策略挡住。jsDelivr / unpkg / cdnjs 都带
 * CORS 头，能取到；取不到就只列出库名并说明原因，不会静默少一堆图标。
 *
 * 于是：页面没引的库不会出现在下拉里；引了哪一版就用哪一版的图标名。
 * 想让更多图标库进来，去「后台自定义样式」用 @import 引一份即可（那段 CSS 只输出到后台）。
 *
 * 两种形态（与 color-picker.js 同构）：
 *
 *   1) 定义端——参数定义页的「枚举值」文本框，多选、写回 JSON：
 *        <input type="text" data-fc-icon-enum value='{"fa-solid fa-user":"用户"}'>
 *      按钮长在输入框右侧，弹层里点图标即加入已选，并【即时】写回枚举值。
 *
 *   2) 渲染端——页面/文章的模板参数表单，单选、只在本参数枚举范围内挑：
 *        <div data-fc-icon data-enum='{"fa-solid fa-user":"用户"}'>
 *          <input type="hidden" name="x" value="fa-solid fa-user">
 *        </div>
 *
 * 两条形态的分工是刻意的：能选哪些图标属于「模板参数定义」的事，
 * 渲染端只负责在定义好的范围里挑一个，与 gradient 的取舍一致——
 * 否则每篇内容各挑一个，图标散落在数据里，改版时收不回来。
 *
 * 值的写法就是可直接用的 class 串：FA 存 "fa-solid fa-user"，Bootstrap Icons 存
 * "bi bi-alarm"，模板里 <i class="<?php echo $v ?>"></i> 即可。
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

	// ── 图标库识别表 ──────────────────────────────────────────────────
	// 这里是白名单：认不出的类名一律不进列表，因为名称对不上就渲染不出字形。
	// 只收「字体图标」库——靠 content:"\eXXX" 或 --fa:"\fXXX" 发字形的才认得出来，
	// Heroicons（只给 SVG）、Material Icons（连字）这类读不到，不要往这里加。
	// prefix 判类名归属（内联 <style> 没有 href，只能靠类名认）；
	// url    判样式表归属，用于跨域时给库名，以及 fetch 失败时报得出是哪个库没读上；
	// base   渲染时要一起带上的基类，靠 [class^="xx-"] 属性选择器上字体的库留空。
	var LIBS = [
		{ key:'fontawesome',     label:'Font Awesome',    base:'fa-solid', prefix:/^fa[bsrl]?-/,   url:/fontawesome|font-awesome/i },
		{ key:'bootstrap-icons', label:'Bootstrap Icons', base:'bi',       prefix:/^bi-/,         url:/bootstrap-icons/i },
		{ key:'remixicon',       label:'Remix Icon',      base:'',         prefix:/^ri-/,         url:/remixicon|remix-icon/i },
		{ key:'phosphor',        label:'Phosphor',        base:'ph',       prefix:/^ph-/,         url:/phosphor/i },
		{ key:'tabler',          label:'Tabler Icons',    base:'ti',       prefix:/^ti-/,         url:/tabler-icons|tabler\/icons/i },
		{ key:'lucide',          label:'Lucide',          base:'',         prefix:/^(?:icon|lucide)-/, url:/lucide/i },
		{ key:'boxicons',        label:'Boxicons',        base:'',         prefix:/^bx[srl]?-/,   url:/boxicons/i }
	];

	function libByClass(cls){
		for( var i = 0; i < LIBS.length; i++ ){
			if( LIBS[i].prefix.test(cls) ) return LIBS[i];
		}
		return null;
	}
	function libByUrl(href){
		href = String(href || '');
		if( !href ) return null;
		for( var i = 0; i < LIBS.length; i++ ){
			if( LIBS[i].url.test(href) ) return LIBS[i];
		}
		return null;
	}

	// ── CSS 规则提取 ──────────────────────────────────────────────────
	// 私用区码位：转义写法（\f007）或真字符（字体子集化后会直接把码位写进去）
	var PUA_RE   = /(?:\\[0-9a-fA-F]{1,6}[ \t]?|[-])/;
	var QUOTED_RE = /(?:^|;)\s*(?:content|--fa)\s*:\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g;

	/** 这条规则是不是在给某个类「发」一个字形码位 */
	function hasGlyph(css){
		QUOTED_RE.lastIndex = 0;
		var m;
		while( (m = QUOTED_RE.exec(css)) ){
			if( PUA_RE.test(m[1]) ) return true;
		}
		return false;
	}

	/**
	 * 从选择器里挑出图标类名，挑不出返回 null
	 *
	 * 只认「纯类名」或「纯类名 + :before/::before」。一条规则可以逗号列多个别名
	 * （FA 的 `.fa-user-alt:before,.fa-user-large:before,…{content:"\f007"}` 就是），
	 * 每个别名都算一个图标。反过来排除了三类：
	 *   - `.ph-thin.ph-alarm`（多类组合，属某个 weight 的写法，单拎出来会重名）
	 *   - `.card .title` 这类后代选择器
	 *   - `[class^="ti-"]`、`:is(…)` 这类非单类的基类规则
	 */
	function iconClassesOf(sel, css){
		if( !hasGlyph(css) ) return null;
		var parts = String(sel).split(','), out = [];
		for( var i = 0; i < parts.length; i++ ){
			var m = /^\.(-?[A-Za-z_][\w-]*)(?::?:?before)?$/.exec( parts[i].trim() );
			if( !m ) return null;
			if( out.indexOf(m[1]) < 0 ) out.push(m[1]);
		}
		return out.length ? out : null;
	}

	/**
	 * FA 的 all.css 把品牌图标排在最后，前面有一条 `.fa-brands{--fa-family:…Brands}`
	 * 作为分界。撞上它就说明「从这里往后的 FA 图标要挂 fa-brands 而不是 fa-solid」。
	 *
	 * 判定收紧到「选择器里除了 .fa-brands/.fab/.fa-classic 没有别的类」：
	 * all.css 开头有一条把 .fa / .fa-solid / .fa-brands … 一锅炖的基类规则，
	 * 不收紧的话它会把整套图标都判成品牌图标。
	 */
	function isFaBrandsSwitch(sel, css){
		if( !/brands/i.test(css) ) return false;
		var tokens = String(sel).match(/\.[A-Za-z][\w-]*/g) || [];
		if( !tokens.length ) return false;
		var set = {};
		for( var i = 0; i < tokens.length; i++ ) set[tokens[i].slice(1)] = 1;
		var keys = Object.keys(set);
		for( var j = 0; j < keys.length; j++ ){
			if( keys[j] !== 'fa-brands' && keys[j] !== 'fab' && keys[j] !== 'fa-classic' ) return false;
		}
		return !!(set['fa-brands'] || set['fab']);
	}

	/** 同源样式表：直接走 CSSOM，不联网 */
	function rulesFromSheet(sheet){
		var out = [];
		(function walk(rules){
			for( var i = 0; i < rules.length; i++ ){
				var r = rules[i];
				if( r.selectorText ){
					out.push({ sel: r.selectorText, css: (r.style && r.style.cssText) || '' });
				}else if( r.cssRules ){
					walk(r.cssRules);
				}
			}
		})(sheet.cssRules);
		return out;
	}

	/** 跨域样式表：只拿得到文本，退化成扁平正则扫（图标规则不会嵌在 @media 里） */
	function rulesFromText(text){
		text = String(text || '').replace(/\/\*[\s\S]*?\*\//g, '');
		var out = [], re = /([^{}]+)\{([^{}]*)\}/g, m;
		while( (m = re.exec(text)) ){
			var sel = m[1].trim();
			if( sel.charAt(0) === '@' ) continue;   // @font-face / @media 外壳
			out.push({ sel: sel, css: m[2] });
		}
		return out;
	}

	// ── 扫描页面样式表 ────────────────────────────────────────────────
	/**
	 * 列出所有待解析的样式表。@import 进来的表不在 document.styleSheets 的顶层，
	 * 而是挂在 CSSImportRule.styleSheet 上，得顺着规则往下钻。
	 */
	function collectTargets(){
		var targets = [], seen = {};

		function addSheet(sheet, depth){
			if( !sheet || depth > 5 ) return;
			var rules = null;
			try { rules = sheet.cssRules; }catch(e){ rules = null; }   // 跨域直接抛，拿不到就是 null
			var href = sheet.href || '';
			if( href ){
				if( seen[href] ) return;
				seen[href] = 1;
			}
			if( rules && rules.length ){
				targets.push({ sheet: sheet, href: href });
				for( var i = 0; i < rules.length; i++ ){
					var r = rules[i];
					if( r.href ) addSheet(r.styleSheet, depth + 1);   // CSSImportRule
				}
			}else if( href ){
				targets.push({ sheet: null, href: href });   // 跨域 / 还没加载完 / 空表
			}
		}

		for( var i = 0; i < document.styleSheets.length; i++ ){
			addSheet(document.styleSheets[i], 0);
		}
		return targets;
	}

	function ingest(rules, href, bag){
		var sheetLib = libByUrl(href);
		var isFa     = !!(sheetLib && sheetLib.key === 'fontawesome');
		var faBrands = false;

		for( var i = 0; i < rules.length; i++ ){
			var r  = rules[i];
			var css = r.css || '';

			// 先看分界（分界规则自己不是图标规则，hasGlyph 会把它挡掉）
			if( isFa && isFaBrandsSwitch(r.sel, css) ) faBrands = true;

			var classes = iconClassesOf(r.sel, css);
			if( !classes ) continue;

			for( var j = 0; j < classes.length; j++ ){
				var cls = classes[j];
				var lib = libByClass(cls);
				if( !lib ) continue;

				var box = bag[lib.key] || (bag[lib.key] = { key: lib.key, label: lib.label, icons: {}, count: 0 });
				if( box.icons[cls] !== undefined ) continue;   // 同一个类在多张表里重复定义时以先见到的为准
				box.icons[cls] = (lib.key === 'fontawesome') ? (faBrands ? 'fa-brands' : 'fa-solid') : lib.base;
				box.count++;
			}
		}
	}

	function fetchSheet(href, bag, broken){
		return fetch(href, { credentials: 'omit' })
			.then(function(res){
				if( !res.ok ) throw new Error('HTTP ' + res.status);
				return res.text();
			})
			.then(function(text){
				ingest(rulesFromText(text), href, bag);
			})
			.catch(function(){
				var lib = libByUrl(href);
				if( lib ){
					var b = broken[lib.key] || (broken[lib.key] = { key: lib.key, label: lib.label, href: href });
					b.href = href;
				}
			});
	}

	// 扫描结果按会话缓存：样式表在页面生命周期里不会变，反复开弹层没必要重扫
	var _scan = null;

	/**
	 * 扫一遍当前页面的样式表
	 * @returns Promise<{libs:Array, broken:Array}>
	 */
	function scan(){
		if( _scan ) return _scan;
		var bag = {}, broken = {}, jobs = [];

		collectTargets().forEach(function(t){
			if( t.sheet ){
				var rules = null;
				try { rules = rulesFromSheet(t.sheet); }catch(e){ rules = null; }
				if( rules && rules.length ){ ingest(rules, t.href, bag); return; }
			}
			if( t.href ) jobs.push( fetchSheet(t.href, bag, broken) );
		});

		_scan = Promise.all(jobs).then(function(){
			var libs = Object.keys(bag).map(function(k){
				var box = bag[k];
				return {
					key:   box.key,
					label: box.label,
					icons: Object.keys(box.icons).map(function(cls){
						return { cls: cls, base: box.icons[cls] };
					})
				};
			});
			libs.sort(function(a, b){ return b.icons.length - a.icons.length; });
			return { libs: libs, broken: Object.keys(broken).map(function(k){ return broken[k]; }) };
		});
		return _scan;
	}

	var IP = fc.iconPicker = { libs: LIBS, scan: scan };

	/** 完整 class 串：基类 + 图标类（该库不需要基类时就是图标类本身） */
	function fullClass(base, cls){ return base ? (base + ' ' + cls) : cls; }

	/** 一个图标格子。data-cls 是要存进枚举的值，data-name 是给人看的短名 */
	function tileHtml(full, name, title){
		return '<button type="button" class="fc-ip-cell" data-cls="' + esc(full) + '"'
			+ ' data-name="' + esc(name) + '" title="' + esc(title || name) + '">'
			+ '<i class="' + esc(full) + '" aria-hidden="true"></i>'
			+ '<span class="fc-ip-cell-name">' + esc(name) + '</span>'
			+ '</button>';
	}

	// ── 弹层 ──────────────────────────────────────────────────────────
	var $mask = null, st = null;

	var BATCH = 200;        // 每批往网格里塞多少个：几千个一次铺出来会明显卡
	var SEARCH_CAP = 600;   // 搜索命中太多时先渲染这么多，剩下的靠关键字收敛

	function helpHtml(){
		var rows = [
			['Font Awesome',     '@import url("https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@7.1.0/css/all.min.css");'],
			['Bootstrap Icons',  '@import url("https://cdn.jsdelivr.net/npm/bootstrap-icons@1.13.1/font/bootstrap-icons.min.css");'],
			['Remix Icon',       '@import url("https://cdn.jsdelivr.net/npm/remixicon@4.6.0/fonts/remixicon.css");'],
			['Phosphor',         '@import url("https://cdn.jsdelivr.net/npm/@phosphor-icons/web@2.1.1/src/regular/style.css");'],
			['Tabler Icons',     '@import url("https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.34.1/dist/tabler-icons.min.css");'],
			['Lucide',           '@import url("https://cdn.jsdelivr.net/npm/lucide-static@0.544.0/font/lucide.css");'],
			['Boxicons',         '@import url("https://cdn.jsdelivr.net/npm/boxicons@2.1.4/css/boxicons.min.css");']
		];
		var list = rows.map(function(r){
			return '<div class="fc-ip-help-row">'
				+ '<div class="fc-ip-help-name">' + esc(r[0]) + '</div>'
				+ '<code class="fc-ip-help-code">' + esc(r[1]) + '</code>'
				+ '</div>';
		}).join('');
		return '<div class="fc-ip-help-inner">'
			+ '<p>' + esc(T('下拉里只列出「当前页面真的加载了」的图标库——图标名是从页面已加载的样式表里现读的，所以引了哪一版就列哪一版，不会出现列表里有、字体里却没有的图标。')) + '</p>'
			+ '<p>' + esc(T('要加库，把下面的 @import 贴进「系统设置 → 全局代码 → 后台自定义样式」，保存后刷新本页即可。')) + '</p>'
			+ '<p class="text-muted">' + esc(T('注意：@import 必须写在整段样式的开头，前面不能有别的规则，否则浏览器会忽略它。')) + '</p>'
			+ list
			+ '<p class="text-muted">' + esc(T('只认「字体图标」：靠 content:"\\eXXX" 或 --fa:"\\fXXX" 发字形的库才能读出来。Heroicons、Material Icons 这类只给 SVG / 连字的库读不到，下拉里不会出现。')) + '</p>'
			+ '<p class="fc-ip-help-go">'
			+ '<a href="/admin/settings?tab=' + encodeURIComponent(T('全局代码')) + '" target="_blank" class="btn btn-sm btn-outline-primary">'
			+ esc(T('去后台自定义样式')) + '</a></p>'
			+ '</div>';
	}

	function build(){
		$mask = $(
			'<div class="fc-ip-mask" hidden>' +
				'<div class="fc-ip-dlg" role="dialog" aria-modal="true">' +
					'<div class="fc-ip-head">' +
						'<span class="fc-ip-title"></span>' +
						'<button type="button" class="fc-ip-x" title="' + esc(T('关闭')) + '">&times;</button>' +
					'</div>' +
					'<div class="fc-ip-bar">' +
						'<select class="form-select form-select-sm fc-ip-lib"></select>' +
						'<input type="text" class="form-control form-control-sm fc-ip-search" spellcheck="false" autocomplete="off">' +
						'<span class="fc-ip-total"></span>' +
						'<button type="button" class="btn btn-sm btn-outline-secondary fc-ip-help-btn">' +
							'<i class="fa-solid fa-circle-question"></i> ' + esc(T('图标库不够？')) +
						'</button>' +
					'</div>' +
					'<div class="fc-ip-help" hidden></div>' +
					'<div class="fc-ip-main">' +
						'<div class="fc-ip-grid-wrap"><div class="fc-ip-grid"></div><div class="fc-ip-more"></div></div>' +
						'<div class="fc-ip-side">' +
							'<div class="fc-ip-side-head">' + esc(T('已选')) + ' <b class="fc-ip-side-n">0</b></div>' +
							'<div class="fc-ip-side-list"></div>' +
							'<div class="fc-ip-side-tip">' + esc(T('名称可以改；拖动左侧手柄调顺序')) + '</div>' +
						'</div>' +
					'</div>' +
					'<div class="fc-ip-foot">' +
						'<span class="fc-ip-foot-tip"></span>' +
						'<button type="button" class="btn btn-sm btn-outline-danger fc-ip-clear">' + esc(T('清空已选')) + '</button>' +
						'<button type="button" class="btn btn-sm btn-primary fc-ip-ok">' + esc(T('完成')) + '</button>' +
					'</div>' +
				'</div>' +
			'</div>'
		).appendTo(document.body);

		$mask.find('.fc-ip-help').html(helpHtml());
		bind();
		return $mask;
	}

	function selectedCount(){
		return Object.keys(st.selected).length;
	}

	/** 把当前筛选结果按批铺进网格 */
	function renderGrid(reset){
		var $grid = $mask.find('.fc-ip-grid');
		if( reset ){ $grid.empty(); st.shown = 0; }

		var cap  = st.capped ? SEARCH_CAP : st.list.length;
		var end  = Math.min(st.list.length, cap, st.shown + BATCH);
		var html = '';

		for( var i = st.shown; i < end; i++ ){
			var it = st.list[i];
			html += tileHtml(it.full, it.name, it.full);
		}
		if( html ) $grid.append(html);
		st.shown = end;

		syncTiles();

		var more = st.list.length - st.shown;
		$mask.find('.fc-ip-more').text(
			more > 0
				? (st.capped
					? T('还有 %s 个匹配，请再输入几个字缩小范围').replace('%s', more)
					: T('向下滚动加载更多（还有 %s 个）').replace('%s', more))
				: ''
		);
	}

	/** 已选状态同步到格子上（搜索/翻页后也得对） */
	function syncTiles(){
		if( st.mode !== 'multi' ) return;
		var sel = st.selected;
		$mask.find('.fc-ip-cell').each(function(){
			var cls = $(this).attr('data-cls');
			$(this).toggleClass('is-on', sel[cls] !== undefined);
		});
	}

	function renderSide(){
		var $list = $mask.find('.fc-ip-side-list');
		var keys  = st.order.filter(function(k){ return st.selected[k] !== undefined; });
		var html  = keys.map(function(k){
			return '<div class="fc-ip-chip" data-cls="' + esc(k) + '">'
				+ '<i class="' + esc(k) + '" aria-hidden="true"></i>'
				+ '<input type="text" class="fc-ip-chip-name" value="' + esc(st.selected[k]) + '">'
				+ '<button type="button" class="fc-ip-chip-del" title="' + esc(T('移除')) + '">&times;</button>'
				+ '</div>';
		}).join('');
		$list.html(html);
		$mask.find('.fc-ip-side-n').text(keys.length);
		$mask.find('.fc-ip-side').toggle(st.mode === 'multi');
		$mask.find('.fc-ip-clear').toggle(st.mode === 'multi' && keys.length > 0);
	}

	/** 多选：即时把已选写回枚举值（不等「完成」，中途切页也不会丢） */
	function writeBack(){
		if( st.mode !== 'multi' || !st.$input ) return;
		var obj = {};
		$mask.find('.fc-ip-side-list .fc-ip-chip').each(function(){
			var cls = $(this).attr('data-cls');
			var lab = $(this).find('.fc-ip-chip-name').val().trim();
			obj[cls] = lab || cls;
			st.selected[cls] = obj[cls];
		});
		st.$input.val(JSON.stringify(obj)).trigger('change');
	}

	function applyKeyword(){
		var kw = String(st.keyword || '').trim().toLowerCase();
		if( !kw ){
			st.list = st.all;
			st.capped = false;
		}else{
			st.list = st.all.filter(function(it){
				return it.name.toLowerCase().indexOf(kw) >= 0 || it.full.toLowerCase().indexOf(kw) >= 0;
			});
			st.capped = st.list.length > SEARCH_CAP;
		}
		renderGrid(true);
		$mask.find('.fc-ip-total').text(
			(st.libKey ? (st.libLabel + ' · ') : '') + T('%s 个图标').replace('%s', st.list.length)
		);
	}

	/** 切库（或单选模式下装载枚举） */
	function setSource(items, label){
		st.all = items;
		st.libLabel = label || '';
		$mask.find('.fc-ip-search').val(st.keyword = '');
		applyKeyword();
	}

	function gridEmpty(msg){
		$mask.find('.fc-ip-grid').html('<div class="fc-ip-empty">' + msg + '</div>');
		$mask.find('.fc-ip-more').text('');
		$mask.find('.fc-ip-total').text('');
	}

	// ── 打开 ──────────────────────────────────────────────────────────
	function show(){
		if( !$mask ) build();
		$mask.prop('hidden', false);
		$mask.find('.fc-ip-grid-wrap').scrollTop(0);
		setTimeout(function(){
			$(document).on('keydown.fcipout', function(e){ if( e.key === 'Escape' ) close(); });
		}, 0);
	}

	function close(){
		if( !$mask ) return;
		$mask.prop('hidden', true);
		$(document).off('.fcipout');
		st = null;
	}

	/**
	 * 打开多选弹层（定义端）
	 * @param {jQuery} $input 枚举值文本框（JSON 就存在这里，选完即时写回）
	 */
	IP.openMulti = function($input){
		var raw = String($input.val() || '').trim();
		var cur = {};
		if( raw ){
			try {
				var parsed = JSON.parse(raw);
				if( !parsed || typeof parsed !== 'object' || Array.isArray(parsed) ) throw new Error('not object');
				cur = parsed;
			}catch(e){
				// 不能「先把解析不了的旧值丢掉、再按新选的覆盖」——那是在替用户删数据。
				// 与其悄悄覆盖，不如让他先看一眼自己的内容。
				fc.msg(T('「枚举值」里的内容不是合法 JSON。图标选择器会整体覆盖它，请先把内容改成 {"图标类名":"显示名称"} 的写法或清空，再来打开。'), 'warning');
				return;
			}
		}

		st = {
			mode: 'multi',
			$input: $input,
			selected: cur,
			order: Object.keys(cur),
			keyword: '',
			libKey: '',
			libLabel: '',
			list: [],
			all: [],
			shown: 0,
			capped: false
		};

		show();
		$mask.removeClass('is-single');
		$mask.find('.fc-ip-title').text(T('选择图标'));
		$mask.find('.fc-ip-search').attr('placeholder', T('按类名搜索，如 arrow、user'));
		$mask.find('.fc-ip-lib').prop('disabled', true).html('<option>' + esc(T('正在读取页面已加载的图标库…')) + '</option>');
		$mask.find('.fc-ip-side').show();
		renderSide();
		gridEmpty('<span class="spinner-border spinner-border-sm me-2"></span>' + esc(T('正在读取页面已加载的图标库…')));

		scan().then(function(res){
			if( !st || st.mode !== 'multi' ) return;   // 扫描期间关掉了

			var $lib = $mask.find('.fc-ip-lib');
			if( !res.libs.length ){
				$lib.html('<option value="">' + esc(T('未检测到图标库')) + '</option>').prop('disabled', true);
				var extra = res.broken.length
					? '<p class="text-danger">' + esc(T('检测到 %s，但样式表跨域读取失败（对方没开 CORS）。换成 jsDelivr / unpkg 这类带 CORS 头的地址，或把 CSS 放到本站目录再引。').replace('%s', res.broken.map(function(b){ return b.label; }).join('、'))) + '</p>'
					: '';
				gridEmpty(
					'<p>' + esc(T('这个页面还没有加载任何图标库，所以没有图标可选。')) + '</p>'
					+ '<p>' + esc(T('到「系统设置 → 全局代码 → 后台自定义样式」里用 @import 引一个图标库，刷新本页后就能在这里挑图标了。')) + '</p>'
					+ extra
					+ '<p><button type="button" class="btn btn-sm btn-outline-primary fc-ip-help-open">' + esc(T('看看怎么引')) + '</button></p>'
				);
				return;
			}

			$lib.prop('disabled', false).html(res.libs.map(function(l){
				return '<option value="' + esc(l.key) + '">' + esc(l.label) + '（' + l.icons.length + '）</option>';
			}).join(''));

			st.libs = res.libs;
			st.broken = res.broken;
			pickLib(res.libs[0].key);
		});
	};

	function pickLib(key){
		var lib = null;
		for( var i = 0; i < st.libs.length; i++ ){
			if( st.libs[i].key === key ){ lib = st.libs[i]; break; }
		}
		if( !lib ) return;
		st.libKey = key;
		$mask.find('.fc-ip-lib').val(key);

		var items = lib.icons.map(function(it){
			return { full: fullClass(it.base, it.cls), name: it.cls };
		});
		setSource(items, lib.label);
	}

	/**
	 * 打开单选弹层（渲染端）
	 * 只在参数枚举给定的范围里挑：能选哪些图标属于「参数定义」的事
	 * @param {jQuery} $box  [data-fc-icon] 容器
	 * @param {object} enums  该参数的枚举 {class串: 显示名称}
	 * @param {function} onPick 选中回调，参数是 class 串
	 */
	IP.openSingle = function($box, enums, onPick){
		var keys = Object.keys(enums || {});
		var items = keys.map(function(k){ return { full: k, name: enums[k] || k }; });

		st = {
			mode: 'single',
			$box: $box,
			onPick: onPick,
			keyword: '',
			list: items,
			all: items,
			shown: 0,
			capped: false,
			selected: {}
		};

		show();
		$mask.addClass('is-single');
		$mask.find('.fc-ip-title').text(T('选择图标'));
		$mask.find('.fc-ip-side').hide();
		$mask.find('.fc-ip-clear').hide();
		$mask.find('.fc-ip-foot-tip').text('');

		if( !items.length ){
			$mask.find('.fc-ip-lib').prop('disabled', true).html('<option value="">' + esc(T('没有可选项')) + '</option>');
			gridEmpty(
				'<p>' + esc(T('这个参数还没有可选的图标。')) + '</p>'
				+ '<p>' + esc(T('先到「页面模板 → 该模板的参数设置」里，把参数的「枚举值」用图标选择器挑出来。'))
				+ esc(T('能选哪些图标属于模板参数定义的事，不在这里现挑。')) + '</p>'
			);
			return;
		}

		$mask.find('.fc-ip-lib').prop('disabled', true).html('<option value="">' + esc(T('本参数允许的图标')) + '</option>');
		$mask.find('.fc-ip-search').attr('placeholder', T('在本参数的图标里搜索'));
		setSource(items, '');
		$mask.find('.fc-ip-total').text(T('%s 个图标').replace('%s', items.length));
	};

	function bind(){
		$mask.on('click', function(e){ if( e.target === $mask[0] ) close(); });
		$mask.find('.fc-ip-x, .fc-ip-ok').on('click', function(){ close(); });

		$mask.find('.fc-ip-help-btn').on('click', function(){
			$mask.find('.fc-ip-help').prop('hidden', function(i, v){ return !v; });
		});
		$mask.on('click', '.fc-ip-help-open', function(){ $mask.find('.fc-ip-help').prop('hidden', false); });

		$mask.find('.fc-ip-lib').on('change', function(){
			if( st && st.mode === 'multi' ) pickLib($(this).val());
		});

		$mask.find('.fc-ip-search').on('input', function(){
			if( !st ) return;
			st.keyword = $(this).val();
			applyKeyword();
		});

		// 滚动到接近底部就把下一批补上
		$mask.find('.fc-ip-grid-wrap').on('scroll', function(){
			if( !st || st.capped ) return;
			var el = this;
			if( el.scrollTop + el.clientHeight >= el.scrollHeight - 120 ) renderGrid(false);
		});

		$mask.find('.fc-ip-grid').on('click', '.fc-ip-cell', function(){
			if( !st ) return;
			var cls  = $(this).attr('data-cls');
			var name = $(this).attr('data-name');

			if( st.mode === 'single' ){
				if( typeof st.onPick === 'function' ) st.onPick(cls);
				close();
				return;
			}

			if( st.selected[cls] !== undefined ){
				delete st.selected[cls];
				st.order = st.order.filter(function(k){ return k !== cls; });
			}else{
				st.selected[cls] = name;
				st.order.push(cls);
			}
			renderSide();
			syncTiles();
			writeBack();
		});

		// 已选面板：改名即时写回
		$mask.on('input', '.fc-ip-chip-name', function(){ writeBack(); });

		$mask.on('click', '.fc-ip-chip-del', function(){
			var cls = $(this).closest('.fc-ip-chip').attr('data-cls');
			delete st.selected[cls];
			st.order = st.order.filter(function(k){ return k !== cls; });
			renderSide();
			syncTiles();
			writeBack();
		});

		$mask.find('.fc-ip-clear').on('click', function(){
			if( !st || !selectedCount() ) return;
			if( !confirm(T('清空已选图标？枚举值会一起被清掉。')) ) return;
			st.selected = {};
			st.order = [];
			renderSide();
			syncTiles();
			writeBack();
		});

		// 已选图标的顺序＝枚举里的顺序，前台按顺序渲染时就是用户排的那个次序
		fc.makeSortable($mask.find('.fc-ip-side-list'), '.fc-ip-chip', function(){
			writeBack();
			renderSide();
		});
	}

	// ── 定义端：枚举值输入框右侧的「选择图标」按钮 ────────────────────
	/**
	 * 初始化作用域内的图标控件（幂等）
	 * @param {jQuery|Element} scope 不传则整个文档
	 */
	IP.init = function(scope){
		var $scope = scope ? $(scope) : $(document);

		// 附加模式：<input|textarea data-fc-icon-enum>（参数定义页 / 系统设置配置项的枚举值）
		$scope.find('[data-fc-icon-enum]').addBack('[data-fc-icon-enum]').each(function(){
			var $input = $(this);
			if( $input.attr('data-fc-icon-ready') ) return;
			$input.attr('data-fc-icon-ready', '1');

			// 已经在 .input-group 里（列定义那行）就不要再套一层壳：
			// input-group 靠 > .form-control 定宽，中间插个 span 会把输入框挤没
			var compact = $input.parent().hasClass('input-group');
			if( !compact ){
				$input.wrap('<span class="fc-ip-inline"></span>');
			}else{
				$input.closest('.input-group').addClass('is-compact');
			}
			$input.after('<button type="button" class="btn btn-sm btn-outline-secondary fc-ip-open" title="' + esc(T('弹出图标库挑图标')) + '">'
				+ '<i class="fa-solid fa-icons"></i>' + (compact ? '' : ' ' + esc(T('选择图标'))) + '</button>');
		});

		// 容器模式：<div data-fc-icon data-enum='{…}'><input type="hidden"></div>
		$scope.find('[data-fc-icon]').addBack('[data-fc-icon]').each(function(){
			var $box = $(this);
			if( $box.attr('data-fc-icon-ready') ) return;
			$box.attr('data-fc-icon-ready', '1').addClass('fc-ip-field');
			// 表格单元格里横向地方小，只留图标（名字挪到 title 上）
			if( $box.attr('data-compact') ) $box.addClass('is-compact');
			var $input = $box.find('input').first().addClass('fc-ip-value');
			$box.append(
				'<button type="button" class="fc-ip-btn"><span class="fc-ip-prev"></span><span class="fc-ip-text"></span></button>' +
				'<button type="button" class="fc-ip-clear-v" title="' + esc(T('清除')) + '">&times;</button>'
			);
			refreshField($box);
		});
	};

	function fieldEnums($box){
		var enums = {};
		try{
			var parsed = JSON.parse($box.attr('data-enum') || '{}');
			if( parsed && typeof parsed === 'object' && !Array.isArray(parsed) ) enums = parsed;
		}catch(e){}
		return enums;
	}

	function refreshField($box){
		var val   = String($box.find('.fc-ip-value').val() || '').trim();
		var enums = fieldEnums($box);
		var name  = val ? (enums[val] || val) : T('未设置');
		$box.find('.fc-ip-prev').html(val ? '<i class="' + esc(val) + '" aria-hidden="true"></i>' : '');
		$box.find('.fc-ip-text').text(name).toggleClass('is-empty', !val);
		// compact（表格单元格）里文字被藏起来了，得让鼠标停上去还能看见选的什么
		$box.find('.fc-ip-btn').attr('title', name);
	}

	$(document)
		.on('click', '.fc-ip-open', function(){
			// 普通形态下输入框和按钮同在一个 .fc-ip-inline 里；列定义那行是直接塞进
			// .input-group 的，两种都能靠 siblings 找到，兜底再往上找一层容器
			var $btn = $(this);
			var $inp = $btn.siblings('[data-fc-icon-enum]').first();
			if( !$inp.length ) $inp = $btn.closest('.fc-ip-inline, .input-group').find('[data-fc-icon-enum]').first();
			if( $inp.length ) IP.openMulti($inp);
		})
		.on('click', '.fc-ip-field .fc-ip-btn', function(){
			var $box = $(this).closest('.fc-ip-field');
			var $input = $box.find('.fc-ip-value');
			IP.openSingle($box, fieldEnums($box), function(cls){
				$input.val(cls).trigger('change');
				refreshField($box);
			});
		})
		.on('click', '.fc-ip-field .fc-ip-clear-v', function(){
			var $box = $(this).closest('.fc-ip-field');
			$box.find('.fc-ip-value').val('').trigger('change');
			refreshField($box);
		});

	// 静态页面（参数定义页等）上的控件在这里一次性初始化；
	// 动态渲染的表单由渲染方自己再调一次
	$(function(){ IP.init(document); });

})(jQuery);
