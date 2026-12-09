/**
 * 英文词条表：中文原文 → 英文。
 *
 * 键必须和源码里 `tr('...')` 的参数**完全一致**（含标点、空格与 `{0}` 占位符）。
 * 缺失的键在英文界面下会回退显示中文，开发环境会提示一次。
 *
 * 生成与校验：键由 `scripts/_i18n-keys.mjs` 从源码提取，
 * 覆盖率由 `scripts/i18n-check.mjs` 在真实页面里扫描中文来兜底。
 */
export const EN: Record<string, string> = {
  /* ---------------- 通用短词与片段 ---------------- */
  '、': ', ',
  '共': 'Total',
  '约': 'about',
  '帧': 'frames',
  '色': 'colors',
  '宽': 'W',
  '高': 'H',
  '前': 'before',
  '左': 'Left',
  '右': 'Right',
  '中': 'Center',
  '手': 'Hand',
  '嘴': 'Mouth',
  '正文': 'Body',
  '标题': 'Title',
  '副标题': 'Subtitle',
  '署名': 'Signature',
  '主标题': 'Headline',
  '小字': 'Small text',
  '大字': 'Big text',
  '卡片': 'Card',
  '色块': 'Color block',
  '气泡': 'Bubble',
  '身体': 'Body',
  '眼睛左': 'Left eye',
  '眼睛右': 'Right eye',
  '引号': 'Quote mark',
  '底部标注': 'Footer note',
  '装饰圆': 'Decor circle',
  ' / 共 {0}s': ' / {0}s total',
  ' → 无损': ' → lossless',
  ' → 需量化': ' → needs quantization',
  ' 等 {0} 个': ' and {0} more',
  '· 目标': '· target',
  '· 已用': '· elapsed',
  '帧 ·': 'frames ·',
  '帧 @': 'frames @',
  's · 帧': 's · frames',
  'MB 帧缓存 ·': 'MB frame buffer ·',
  '% 画面。': '% of the frame.',
  '{0} 帧 · {1}s': '{0} frames · {1}s',
  '{0} 个文件': '{0} files',
  '{0} 秒，第 {1} 帧': '{0}s, frame {1}',
  '{0} 副本': '{0} copy',
  '{0}图层 {1}': '{0} layer {1}',
  '」的小物件': '" stickers',
  '没有匹配「': 'No stickers match "',
  '已选 ·': 'Selected ·',
  '超出 {0}': 'over {0}',
  '上限 {0}': 'limit {0}',
  '余量 {0}': 'headroom {0}',
  '平均 {0} 色': '{0} colors on average',
  '个主色覆盖': 'dominant colors cover',
  '取前': 'take the first',
  '每帧': 'per frame',
  '仅首帧': 'first frame only',
  '以内': ' or less',
  '自动压到': 'Auto-fit to ',
  '源尺寸': 'Source',

  /* ---------------- 顶栏与全局 ---------------- */
  '原色 GIF 工坊': 'ColorTrue GIF Studio',
  '原色 GIF 工坊 · ColorTrue': 'ColorTrue GIF Studio',
  '原色 GIF 工坊 · ColorTrue — 高保真 GIF 动画制作与平台交付':
    'ColorTrue GIF Studio — Color-accurate GIF animation and platform-ready export',
  '面向品牌与运营团队的 GIF 动效生产工具：图层、关键帧、时间轴一体化编辑，跨调色板与感知抖动保证色彩还原，内置小红书、微信规范预设，导出即合规并附逐像素色差报告。':
    'A GIF motion tool for brand and ops teams: layers, keyframes and a timeline in one editor, a cross-frame palette with perceptual dithering for color fidelity, built-in Xiaohongshu and WeChat presets, and compliant exports with a per-pixel color report.',
  '高保真 GIF 动画构建与平台规范导出': 'Color-accurate GIF animation with platform-compliant export',
  '模板': 'Templates',
  '工程 ▾': 'Project ▾',
  '保存到本地': 'Save to browser',
  '恢复上次保存': 'Restore last save',
  '导出 .json': 'Export .json',
  '打开 .json': 'Open .json',
  '导入素材': 'Import media',
  '关于': 'About',
  '项目与作者信息': 'Project and author info',
  '键盘快捷键': 'Keyboard shortcuts',
  '键盘快捷键 (?)': 'Keyboard shortcuts (?)',
  '↶ 撤销': '↶ Undo',
  '↷ 重做': '↷ Redo',
  '撤销': 'Undo',
  '重做': 'Redo',
  '撤销 Ctrl+Z': 'Undo Ctrl+Z',
  '重做 Ctrl+Shift+Z': 'Redo Ctrl+Shift+Z',
  '导出 GIF': 'Export GIF',
  '导出 GIF · Ctrl+E': 'Export GIF · Ctrl+E',
  '返回首页': 'Back to home',
  '进入工作台': 'Open the studio',
  '关于项目': 'About',
  '关于这个项目': 'About this project',
  '查看项目详情': 'See project details',
  '切换语言': 'Switch language',
  '未命名工程': 'Untitled project',
  '已存到浏览器本地': 'Saved in this browser',
  '已存到浏览器本地（序列素材不入档：{0}）': 'Saved in this browser (sequence media is not archived: {0})',
  '工程文件已导出': 'Project file exported',
  '工程已导出（序列素材需重新导入：{0}）': 'Project exported (re-import sequence media: {0})',
  '工程已载入': 'Project loaded',
  '已恢复上次保存的工程': 'Restored the last saved project',
  '无法读取工程文件': 'Cannot read the project file',
  '不是原色 GIF 工坊的工程文件': 'Not a ColorTrue GIF Studio project file',
  '工程文件不是合法的 JSON': 'The project file is not valid JSON',
  '工程文件结构异常': 'Malformed project file',
  '已导入 {0} · {1} 帧': 'Imported {0} · {1} frames',
  '已导入 {0} 张图片': 'Imported {0} images',
  '由 Node.js 直接承载运行 · 图像处理全程在浏览器本地完成':
    'Served directly by Node.js · all image processing stays in your browser',

  /* ---------------- 左侧面板 ---------------- */
  '平台预设': 'Platform presets',
  '添加内容': 'Add content',
  '基础': 'Basic',
  '小物件': 'Stickers',
  '文字': 'Text',
  '图片': 'Image',
  '矩形': 'Rectangle',
  '圆形': 'Circle',
  '三角': 'Triangle',
  '三角形': 'Triangle',
  '图层': 'Layers',
  '素材库': 'Asset library',
  '清空画布': 'Clear canvas',
  '搜索小物件': 'Search stickers',
  '搜索小物件…': 'Search stickers…',
  '小物件是矢量图形，放大到任何输出尺寸都清晰，不占内存。':
    'Stickers are vector shapes: sharp at any export size and they cost no memory.',
  '复制': 'Duplicate',
  '删除': 'Delete',
  '上移': 'Move up',
  '下移': 'Move down',
  '隐藏': 'Hide',
  '显示': 'Show',
  '隐藏图层': 'Hide layer',
  '显示图层': 'Show layer',
  '还没有图层': 'No layers yet',
  '添加「{0}」': 'Add "{0}"',
  '双击编辑文字': 'Double-click to edit',

  /* ---------------- 小物件名称与分组 ---------------- */
  '强调': 'Emphasis',
  '装饰': 'Decor',
  '标记': 'Markers',
  '氛围': 'Mood',
  '自然': 'Nature',
  '星芒': 'Sparkle',
  '闪光群': 'Sparkle cluster',
  '五角星': 'Star',
  '爱心': 'Heart',
  '闪电': 'Bolt',
  '火焰': 'Flame',
  '皇冠': 'Crown',
  '对勾徽章': 'Check badge',
  '加号徽章': 'Plus badge',
  '礼花': 'Confetti',
  '放射线': 'Burst lines',
  '强调下划线': 'Underline',
  '蝴蝶结': 'Bow',
  '光环': 'Halo',
  '胶带': 'Tape',
  '圆形相框': 'Round frame',
  '取景角框': 'Corner frame',
  '同心圆环': 'Rings',
  '音符': 'Note',
  '定位标记': 'Location pin',
  '指示箭头': 'Arrow',
  '时钟': 'Clock',
  '对话气泡': 'Speech bubble',
  '泡泡': 'Bubbles',
  '星球': 'Planet',
  '云朵': 'Cloud',
  '对称双云': 'Twin clouds',
  '左云': 'Left cloud',
  '右云': 'Right cloud',
  '雨云': 'Rain cloud',
  '月亮': 'Moon',
  '太阳': 'Sun',
  '雪花': 'Snowflake',
  '雨滴': 'Raindrop',
  '叶子': 'Leaf',
  '花瓣': 'Petal',
  '波浪线': 'Wave',
  '害羞斜线': 'Blush lines',
  '腮红': 'Blush',
  '挥手表情': 'Waving face',
  '等待中的三个点': 'Typing dots',
  '条1': 'Bar 1',
  '条2': 'Bar 2',
  '条3': 'Bar 3',
  '序号1': 'Index 1',
  '序号2': 'Index 2',
  '序号3': 'Index 3',
  '标题1': 'Title 1',
  '标题2': 'Title 2',
  '标题3': 'Title 3',
  '说明1': 'Caption 1',
  '说明2': 'Caption 2',
  '说明3': 'Caption 3',
  '点1': 'Dot 1',
  '点2': 'Dot 2',
  '点3': 'Dot 3',

  /* ---------------- 模板 ---------------- */
  '选择模板': 'Choose a template',
  '模板会用当前画布尺寸重建图层，动画关键帧已预设好，可直接微调':
    'A template rebuilds the layers at the current canvas size with keyframes ready to tweak',
  '换预设': 'Switches preset',
  '需透明底': 'Needs transparency',
  '文字动效': 'Text motion',
  '信息卡': 'Info card',
  '表情': 'Sticker',
  '封面': 'Cover',
  '直播引导': 'Live cue',
  '口播字幕': 'Talking captions',
  '图文卡点': 'Beat cut',
  '这个分类还没有模板': 'No templates in this filter yet',
  '害羞云朵': 'Blushing clouds',
  '打卡徽章': 'Check-in badge',
  '打气星芒': 'Cheer sparkle',
  '直播关注引导': 'Follow prompt',
  '直播倒计时': 'Live countdown',
  '感谢支持': 'Gift thanks',
  '评论区引导': 'Comment prompt',
  '口播字幕条': 'Caption bar',
  '竖版金句卡': 'Vertical quote card',
  '图文卡点首图': 'Beat-cut opener',
  '主文案': 'Headline',
  '副文案': 'Subhead',
  '小标题': 'Eyebrow',
  '金句': 'Quote',
  '号码3': 'Digit 3',
  '号码2': 'Digit 2',
  '号码1': 'Digit 1',
  '角框0横': 'Corner 0 H',
  '角框0竖': 'Corner 0 V',
  '角框1横': 'Corner 1 H',
  '角框1竖': 'Corner 1 V',
  '角框2横': 'Corner 2 H',
  '角框2竖': 'Corner 2 V',
  '角框3横': 'Corner 3 H',
  '角框3竖': 'Corner 3 V',
  '数字3': 'Digit 3',
  '数字2': 'Digit 2',
  '数字1': 'Digit 1',
  '底环': 'Base ring',
  '圆环': 'Ring',
  '提示': 'Hint',
  '脉冲环': 'Pulse ring',
  '字幕底': 'Caption plate',
  '强调条': 'Accent bar',
  '字幕上行': 'Caption line 1',
  '字幕下行': 'Caption line 2',
  '卡点0': 'Beat 0',
  '卡点1': 'Beat 1',
  '卡点2': 'Beat 2',
  '主星芒': 'Main sparkle',
  '小星芒左': 'Small sparkle L',
  '小星芒右': 'Small sparkle R',
  '闪光': 'Sparkle',
  '说明': 'Note',
  '今天已打卡': 'Checked in today',
  '加油': 'Go for it',
  '点个关注': 'Hit follow',
  '不迷路 · 每晚 8 点开播': 'Stay tuned · live 8pm nightly',
  '马上开播': 'Going live',
  '谢谢支持': 'Thanks for the love',
  '礼物已收到 ♥': 'Gift received ♥',
  '评论区': 'Comments',
  '告诉我\n你的答案': 'Tell me\nyour answer',
  '你有没有发现': 'Have you noticed',
  '这个细节': 'this detail',
  '说出来的\n才算数': 'Only what you say\ncounts',
  '— 记在本子上': '— noted in the journal',
  '今日份': "Today's",
  '好心情': 'good mood',
  '第 1 张 · 一共 9 张': 'Post 1 of 9',
  '标题逐字浮现': 'Typewriter headline',
  '引用卡片': 'Quote card',
  '三点信息卡': 'Three-point card',
  '封面大字': 'Cover headline',
  '原色之美\n不该被压扁': 'True colors\nshould not be flattened',
  '好的设计\n是让颜色自己说话': 'Good design\nlets color speak',
  '掉色\n退散': 'Banding\nbegone',
  '— 原色工坊': '— ColorTrue Studio',
  '为什么 GIF 会掉色': 'Why GIFs lose color',
  '三个被忽略的细节': 'Three overlooked details',
  '色板逐帧重置': 'Palette reset per frame',
  'RGB 空间量化': 'Quantized in RGB',
  '关闭抖动': 'Dithering off',
  '颜色来回跳变': 'Colors flicker',
  '肤色与渐变失真': 'Skin tones and gradients drift',
  '渐变成硬色阶': 'Gradients turn into bands',

  /* ---------------- 动画预设 ---------------- */
  '动画预设': 'Motion presets',
  '点击即套用': 'Click to apply',
  '套用「{0}」': 'Apply "{0}"',
  '入场': 'Entrance',
  '持续': 'Loop',
  '出场': 'Exit',
  '淡入': 'Fade in',
  '上滑': 'Slide up',
  '左滑': 'Slide left',
  '放大进入': 'Zoom in',
  '弹出': 'Pop',
  '呼吸': 'Breathe',
  '漂浮': 'Float',
  '摇摆': 'Sway',
  '旋转': 'Spin',
  '闪烁': 'Blink',
  '淡出': 'Fade out',
  '缩小消失': 'Shrink out',
  '渐入': 'Ease in',
  '渐出': 'Ease out',
  '缓入缓出': 'Ease in-out',
  '回弹': 'Back out',
  '阶跃': 'Step',

  /* ---------------- 右侧面板 ---------------- */
  '变换与动画': 'Transform & motion',
  '画布设置': 'Canvas settings',
  '未选中图层。以下是整体画面设置。': 'No layer selected. These are the scene-wide settings.',
  '文字属性': 'Text',
  '图片属性': 'Image',
  '视频属性': 'Video',
  '序列帧属性': 'Sequence',
  'GIF 属性': 'GIF',
  '小物件属性': 'Sticker',
  '形状属性': 'Shape',
  '名称': 'Name',
  '内容': 'Content',
  '文字内容': 'Text content',
  '字号': 'Size',
  '字重': 'Weight',
  '颜色': 'Color',
  '对齐': 'Align',
  '行高': 'Line height',
  '字距': 'Letter spacing',
  '描边': 'Stroke',
  '描边颜色': 'Stroke color',
  '描边粗细': 'Stroke width',
  '文字底色': 'Text background',
  '文字底色颜色': 'Text background color',
  '文字底色圆角': 'Text background radius',
  '打字机动画': 'Typewriter',
  '打字机动画时长': 'Typewriter duration',
  '开启': 'On',
  '关闭': 'Off',
  '清除': 'Clear',
  '尺寸': 'Size',
  '宽度': 'Width',
  '高度': 'Height',
  '圆角': 'Radius',
  '显示宽度': 'Display width',
  '主色': 'Primary',
  '辅色': 'Secondary',
  '填充': 'Fill',
  '填充色': 'Fill color',
  '换个款式': 'Swap style',
  '尺寸与动画保持不变': 'Size and motion are kept',
  '换成{0}': 'Switch to {0}',
  '矢量绘制，可放大到任意尺寸而不失真。配合「动画预设」能做出点缀、强调与气氛。':
    'Vector drawn, so it stays sharp at any size. Pair it with motion presets for accents and mood.',
  '画布宽度': 'Canvas width',
  '画布高度': 'Canvas height',
  '帧率': 'Frame rate',
  '时长': 'Duration',
  '背景': 'Background',
  '背景类型': 'Background type',
  '背景颜色': 'Background color',
  '透明': 'Transparent',
  '不透明': 'Opaque',
  '纯色': 'Solid',
  '线性': 'Linear',
  '径向': 'Radial',
  '起始色': 'Start color',
  '结束色': 'End color',
  '渐变起始色': 'Gradient start color',
  '渐变结束色': 'Gradient end color',
  '渐变角度': 'Gradient angle',
  '角度': 'Angle',
  '标签': 'Tag',
  '关键帧': 'Keyframes',
  '启用动画': 'Enable motion',
  '在当前时间加帧': 'Add keyframe here',
  '启用动画后会记录当前状态作为第一个关键帧。适合做位移、缩放、淡入淡出。':
    'Enabling motion records the current state as the first keyframe. Good for moves, scaling and fades.',
  '拖动时间轴到目标时刻，再调整参数即可写入最近的关键帧，自动生成补间。':
    'Scrub the timeline to the moment you want, then change a value — it writes to the nearest keyframe and tweens the rest.',
  '缓动曲线': 'Easing curve',
  '删除第 {0} 个关键帧': 'Delete keyframe {0}',
  '跳到该时间': 'Jump to this time',
  '跳到 {0} 的关键帧，{1} 秒': 'Jump to the {0} keyframe at {1}s',
  '{0} 的关键帧，{1} 秒': 'Keyframe of {0} at {1}s',
  '位置 / 缩放 / 不透明度': 'Position / scale / opacity',
  '粘贴图片': 'Pasted image',
  'X 坐标': 'X position',
  'Y 坐标': 'Y position',
  '缩放': 'Scale',
  '不透明度': 'Opacity',
  '视频': 'Video',
  '图片序列': 'Image sequence',
  '序列帧': 'Sequence',
  'GIF 动图': 'GIF',
  '循环起点': 'Loop start',
  '画质增强': 'Enhance',
  '锐化': 'Sharpen',
  '锐化强度': 'Sharpen amount',
  '边缘平滑': 'Smooth edges',
  '透明边缘平滑强度': 'Edge smoothing amount',
  '锐化提升边缘对比，改善放大后发虚；边缘平滑把 GIF 的 1bit 硬边还原成柔和过渡。':
    'Sharpen boosts edge contrast to fix upscaled blur; edge smoothing turns the 1-bit GIF edge back into a soft transition.',
  '当前预设为不透明背景，边缘平滑的效果能完整保留。':
    'The current preset has an opaque background, so edge smoothing is fully preserved.',
  ' 锐化偏高可能出现白边，建议 40~60。':
    ' High sharpening can cause white fringes — 40 to 60 is a good range.',
  '素材发虚或边缘有锯齿时开启。只会影响显示与导出，不会改动原始帧。':
    'Turn this on when the source looks soft or the edges are jagged. It only affects preview and export, never the original frames.',
  '该 GIF 已按当前动画计时循环播放。导出的画质取决于原帧的像素质量，如果是旧的低色深 GIF，重编码只能避免「再损失一次」。':
    'This GIF loops on the timeline. Export quality depends on the source pixels — for an old low-color GIF, re-encoding can only avoid losing color a second time.',
  '视频已抽成固定帧率的序列帧，跟随时间轴循环。导出时重新量化，不会有 H.264 色块。':
    'The video was sampled into a fixed-rate sequence that loops on the timeline. Export re-quantizes it, so there are no H.264 blocks.',
  '文件夹里的图片已按文件名排序成逐帧序列，跟随时间轴循环。':
    'The images in the folder were ordered by filename into a frame sequence that loops on the timeline.',

  /* ---------------- 画布与时间轴 ---------------- */
  '画布是空的': 'The canvas is empty',
  '从下面任选一个起点，或把图片、视频、GIF 直接拖到这里':
    'Pick a starting point below, or drop an image, video or GIF here',
  '加文字': 'Add text',
  '加小物件': 'Add a sticker',
  '套用模板': 'Use a template',
  '播放': 'Play',
  '暂停': 'Pause',
  '播放 / 暂停': 'Play / pause',
  '播放/暂停 (空格)': 'Play / pause (Space)',
  '时间轴': 'Timeline',
  '回到开头': 'Back to start',
  '跳到开头 / 结尾（焦点在时间轴上）': 'Jump to start / end (timeline focused)',
  '逐帧前后移动': 'Step one frame back / forward',
  '在当前位置插入关键帧': 'Insert a keyframe here',
  '在当前位置插入关键帧 (K)': 'Insert a keyframe here (K)',
  '先选中一个图层': 'Select a layer first',
  '删除选中的图层': 'Delete the selected layer',
  '吸附到中线': 'Snap to center',
  '缩放画布': 'Zoom the canvas',
  '导入图片 / 视频 / GIF': 'Import image / video / GIF',
  '打开导出面板': 'Open the export panel',
  '显示 / 关闭本面板': 'Show / hide this panel',
  '文件': 'File',
  '编辑': 'Edit',
  '空格': 'Space',
  '拖动': 'Drag',
  '滚轮': 'Wheel',
  '拖入文件': 'Drop files',
  '在画布或时间轴上操作时生效；输入框内不触发':
    'Active on the canvas or timeline; disabled while typing in a field',
  '拖动画布移动图层 · Shift 吸附中线 · Ctrl+滚轮缩放':
    'Drag to move a layer · Shift snaps to center · Ctrl+wheel zooms',
  '缩小': 'Zoom out',
  '放大': 'Zoom in',
  '可滚动查看': 'Scrollable',
  '放大到 100%（一个画布像素对一个屏幕像素）':
    'Jump to 100% — one canvas pixel per screen pixel',
  '适应': 'Fit',
  '适应窗口': 'Fit to window',
  '参考线': 'Guides',
  '显示安全区参考线': 'Show safe-area guides',
  '◆ 插帧': '◆ Interpolated',

  /* ---------------- 调色板视图 ---------------- */
  '当前帧色彩': 'Colors in this frame',
  ' GIF 上限 256 色，超出部分会被压缩 —— 这正是普通工具掉色的根源。':
    ' GIF caps at 256 colors and squeezes the rest — that is exactly where ordinary tools lose color.',
  ' 色彩在此处可直接无损写入 GIF。': ' Colors here can be written to GIF losslessly.',
  '与': ' and ',
  '解码中…': 'Decoding…',
  '二分求解': 'Binary search',
  '三点': 'Three dots',
  '帧数': 'Frames',
  '旧 GIF 已损失色深无法还原，但拿到像素级原帧后，重新编码可避免「再掉一次色」。':
    'Color depth already lost in an old GIF cannot be restored, but once you have the original pixels, re-encoding avoids losing color a second time.',

  /* ---------------- 导入面板 ---------------- */
  '导入到画布': 'Import to canvas',
  '拖入文件，或点击选择': 'Drop files here, or click to choose',
  'GIF / MP4 / WebM / MOV，可多选': 'GIF / MP4 / WebM / MOV, multiple allowed',
  '把整个文件夹的图片按顺序做成逐帧动画': 'Turn a whole folder of images into a frame-by-frame animation',
  '选择图片文件夹': 'Choose an image folder',
  '按文件名自然排序 → 逐帧序列': 'Natural filename order → frame sequence',
  '文件夹里的图片按文件名顺序排成序列帧，即逐帧动画素材。':
    'Images in the folder are ordered by filename into a frame sequence — a frame-by-frame animation source.',
  '按固定帧率抽帧后作为动画图层，可叠加文字与关键帧，再按平台规范导出 GIF。':
    'Sampled at a fixed frame rate into an animation layer. Stack text and keyframes on top, then export a compliant GIF.',
  '导入后它会是一个普通图层：可以叠文字与小物件、套动画预设、打关键帧，再统一导出。':
    'It becomes a normal layer: stack text and stickers, apply motion presets, add keyframes, then export everything together.',
  '作为动画图层': 'as an animation layer',
  '作为逐帧动画': 'as a frame-by-frame animation',
  '抽帧帧率': 'Sample rate',
  '重新抽帧': 'Resample',
  '没有识别到可用素材：请选 GIF、视频，或包含 2 张以上图片的文件夹。':
    'No usable media found. Pick a GIF, a video, or a folder with at least 2 images.',
  '至少需要 2 张图片才能组成序列帧': 'At least 2 images are needed to make a sequence',
  '只有 1 张图片，请用左侧「图片」按钮添加，或选择多于 1 张的文件夹做序列帧。':
    'Only one image. Use the "Image" button on the left, or pick a folder with more than one image for a sequence.',
  '文件夹里没有可用的图片': 'No usable images in that folder',
  '视频共 {0}s，已取前 {1}s。': 'The video is {0}s long; the first {1}s are used.',
  '为控制内存，按间隔抽稀了 {0} 帧，仅保留 {1} 帧。':
    'To bound memory, {0} frames were skipped; {1} frames are kept.',
  '素材以原始分辨率保存，导出时按输出尺寸从高位深重采样，不会二次压缩。':
    'Media is kept at full resolution and resampled from full depth at export — no second compression.',
  '⚠ 这批素材占约': '⚠ This media takes about',
  'MB 帧内存，超出建议上限（': 'MB of frame memory, over the suggested limit (',
  'MB）。可降低尺寸或减少帧数，否则编辑时会卡顿。':
    'MB). Lower the size or the frame count, otherwise editing will stutter.',
  '视频解码超时，请缩短截取时长或换一个编码格式':
    'Video decoding timed out. Shorten the clip or try another codec.',
  '视频解码失败': 'Video decoding failed',
  '视频解码失败，可能是浏览器不支持的编码格式':
    'Video decoding failed — the codec may not be supported by this browser',
  '无法读取视频尺寸': 'Cannot read the video size',
  '无法读取视频时长': 'Cannot read the video duration',
  '不是有效的 GIF 文件': 'Not a valid GIF file',
  '该 GIF 没有可用的帧': 'This GIF has no usable frames',
  'GIF 尺寸无效': 'Invalid GIF size',
  'GIF 缺少颜色表': 'The GIF has no color table',
  'GIF 帧数为 0': 'The GIF has 0 frames',
  '无法读取 GIF 轨道': 'Cannot read the GIF track',
  '等待 {0} 超时': 'Timed out waiting for {0}',
  '无法创建画布': 'Cannot create the canvas',
  '无法创建 2D 画布上下文': 'Cannot create a 2D canvas context',

  /* ---------------- 导出面板 ---------------- */
  '编码器': 'Encoder',
  '编码质量': 'Quality',
  'gifski 高保真': 'gifski High fidelity',
  'gifenc 极速': 'gifenc Fast',
  'gifenc 小体积': 'gifenc Small file',
  '跨帧共享调色板 + 时序抖动，每帧可用上千色，画质最好':
    'Shared cross-frame palette with temporal dithering — thousands of colors per frame and the best quality',
  '纯 JS 编码，适合草图预览，色深较浅': 'Pure JS encoding, good for drafts; shallower color depth',
  '限制 128 色，用于强行落到体积上限': 'Capped at 128 colors to force the file under the size limit',
  '推荐': 'Recommended',
  '100 为最高画质。85 是实测的甜点：体积和速度都明显优于 90，画质差异肉眼看不出来。 gifski 会在整段动画上做调色板优化，避免逐帧跳色。':
    '100 is the best quality. 85 is the measured sweet spot: clearly smaller and faster than 90, with no visible difference. gifski optimizes the palette across the whole animation to avoid frame-to-frame color shifts.',
  '启用 Oklab 感知抖动': 'Enable perceptual Oklab dithering',
  '输出': 'Output',
  '输出尺寸': 'Output size',
  '帧数与时长': 'Frames & duration',
  '体积上限': 'Size limit',
  '不限': 'None',
  '不限制体积': 'No size limit',
  '（自动压到以内）': ' (auto-fit under it)',
  '（未启用自动压缩）': ' (auto-fit off)',
  '（已偏离预设）': ' (differs from the preset)',
  '体积上限自动求解': 'Automatic size fitting',
  '二分搜索质量/色数/帧率，画质与体积两头兼顾':
    'Binary-searches quality, colors and frame rate to balance fidelity and size',
  '针对微信表情 500KB 等硬性限制，系统在质量、色数与帧率上做二分搜索， 自动定位「满足上限且画质最优」的配置，免去人工反复试错。':
    'For hard limits like the 500KB WeChat sticker cap, the exporter binary-searches quality, color count and frame rate to find the best-looking config that fits — no manual trial and error.',
  '该预设要求透明背景。透明区域只支持 1bit alpha，边缘会有锯齿，建议给主体加描边。':
    'This preset needs a transparent background. Transparency is 1-bit only, so edges will be jagged — add a stroke to the subject.',
  '尺寸过大 · 请调小后再编码': 'Size too large — reduce it before encoding',
  '建议把输出尺寸改小，或缩短动画时长。': 'Reduce the output size or shorten the animation.',
  '建议：尺寸降到 720 以内，或把帧率/时长调小。':
    'Tip: keep the size under 720, or lower the frame rate / duration.',
  '⚠ 这个尺寸编不动：': '⚠ This size is too much to encode:',
  '帧需要约': 'frames need about',
  'MB 帧缓存， 超过浏览器上限（256 MB）。': 'MB of frame buffer, over the browser limit (256 MB).',
  '当前尺寸最多约 {0} 帧。': 'At this size you get about {0} frames.',
  '建议：把尺寸降到 720 以内，或把帧率/时长调小。GIF 在 720 宽已经足够清晰。':
    'Tip: keep the size under 720, or lower the frame rate / duration. GIF looks sharp enough at 720 wide.',
  '这个尺寸下 {0} 帧需要约 {1} MB 帧缓存，': 'At this size, {0} frames need about {1} MB of frame buffer,',
  '超出浏览器安全上限（≈{0} MB）。\n': 'over the browser safety limit (≈{0} MB).\n',
  '当前 {0}×{1} 最多约 {2} 帧（22 秒内按 {3}fps）。\n':
    'At {0}×{1} you get about {2} frames ({3}fps within 22 seconds).\n',
  '预览与质检': 'Preview & QA',
  '点击「开始编码」后，这里会显示导出的 GIF，并给出实测色差报告':
    'Press "Start encoding" and the exported GIF appears here with a measured color report',
  '开始编码': 'Start encoding',
  '重新编码': 'Re-encode',
  '下载 GIF': 'Download GIF',
  '准备': 'Preparing',
  // 编码进度阶段名：encoder.ts 里是当作 token 用的（不能翻译，否则 ExportPanel
  // 的 phase === '编码' 判断会失效），只在显示处包 tr()，所以词条要补在这里
  '选封面': 'Picking cover frame',
  '渲染帧': 'Rendering frames',
  '编码': 'Encoding',
  '质检': 'Quality check',
  '导出预览': 'Export preview',
  '色差统计': 'Color error',
  '画面全透明，无可比像素。请添加内容后重试。':
    'The frame is fully transparent, so there is nothing to compare. Add content and try again.',
  '平均色差 ΔE': 'Mean ΔE',
  '95% 分位 ΔE': '95th percentile ΔE',
  '最差 ΔE': 'Worst ΔE',
  '大面积高误差才算问题': 'Only large high-error areas count',
  '色带倾向': 'Banding tendency',
  '越低渐变更平滑': 'Lower means smoother gradients',
  '比对像素': 'Pixels compared',
  '透明边缘已剔除': 'Transparent edges excluded',
  '实际输出': 'Actual output',
  '与设定一致': 'matches the setting',
  '已按引擎限制调整': 'adjusted by the engine',
  '帧数 / 编码耗时': 'Frames / encode time',
  '每帧色数': 'Colors per frame',
  '文件体积': 'File size',
  '人眼不可分辨': 'invisible to the eye',
  '细看可察觉': 'visible on close inspection',
  '明显偏色': 'clearly off',
  'gifski 正在为整段动画挑最优调色板，这一步不返回进度，但一直在跑':
    'gifski is searching for the best palette across the whole animation. This step reports no progress, but it is running.',
  '质量自动适配：已在 {0} KB 内取到最优画质（质量 {1}）':
    'Auto-fit: best quality found within {0} KB (quality {1})',
  '最高画质已满足 {0} KB 上限': 'Top quality already fits the {0} KB limit',
  '已切换为小体积编码器并满足 {0} KB 上限': 'Switched to the small-file encoder to fit the {0} KB limit',
  '已把帧率降到 {0} fps 以满足 {1} KB 上限': 'Lowered the frame rate to {0} fps to fit the {1} KB limit',
  '这个尺寸下 {0} KB 确实压不进去（最小约 {1} KB）。':
    'At this size {0} KB is genuinely unreachable (the minimum is about {1} KB).',
  '首帧原本是空白（入场动画从透明开始），已把循环起点移到 {0}s，':
    'The first frame was blank (the entrance animation starts transparent), so the loop start moved to {0}s,',
  '这样平台取首帧作封面时不会是一片白。':
    'so the cover a platform takes from the first frame will not be blank.',
  '高质量通道响应超时，已自动改用兼容编码器完成本次导出（画质略低）。':
    'The high-quality channel timed out, so this export used the compatible encoder instead (slightly lower quality).',
  '编码超时（超过 {0} 秒未完成）。帧数或尺寸偏大时可能发生，':
    'Encoding timed out (no result after {0} seconds). This can happen with very large sizes or frame counts,',
  '请把帧率或时长调小后重试；下次编码会自动改用兼容模式。':
    'Lower the frame rate or duration and retry; the next encode will use the compatible mode automatically.',
  'gifski 编码失败': 'gifski encoding failed',
  'gifski Worker 启动失败，请刷新页面重试': 'The gifski worker failed to start — refresh the page and try again',
  '导出后可直接分享。朋友圈动图建议控制在 5MB 内，首帧要能独立表达信息。':
    'Ready to share. Keep Moments GIFs under 5MB and make sure the first frame stands on its own.',
  '投稿微信表情开放平台前请确认：240×240、透明底、≤500KB、时长 ≤3 秒。 一套需 8~24 张，且须全部为动态或全部为静态。':
    'Before submitting to the WeChat sticker platform: 240×240, transparent, ≤500KB, ≤3 seconds. A set needs 8 to 24 images, all animated or all static.',
  '小红书群聊与评论表情走「表情包」面板发送，300×300 透明底最稳。 动图建议控制在 2 秒内的短循环，体积压到 2MB 内，加载更快、不易被转成静态图。':
    'Xiaohongshu chat and comment stickers go through the sticker panel; 300×300 on a transparent background is safest. Keep loops under 2 seconds and files under 2MB so they load fast and are less likely to be flattened.',
  '抖音群聊只有走「表情包 → 添加自定义表情」才能保留动态，直接发图文会被转成静帧。 单张建议 ≤5MB、时长 2 秒内，240×240 是表情面板的实际显示尺寸，做更大只是白占体积。':
    'Douyin chat only keeps animation through "Stickers → Add custom sticker"; sending it as a post turns it into a still. Aim for ≤5MB and under 2 seconds — 240×240 is the real display size in the sticker panel, so anything larger just wastes bytes.',
  '竖屏贴片导出时保持透明底，直接拖进剪映即可叠在画面上。若要发布成抖音图文，平台会把 GIF 转成静帧，动态只在视频里保留。':
    'Portrait overlays export on a transparent background — drop them straight onto a clip. Published as a Douyin image post, the platform flattens the GIF to a still; the motion only survives inside video.',
  '小红书正文 GIF 上限 10MB，但笔记里内嵌显示宽度只有 540px 左右， 导出 540 宽就够清晰，体积还能小一半以上。若上传后不动， 说明被转成了静态图，可改成 3 秒内的短循环或改发 WebP。':
    'Xiaohongshu posts allow GIFs up to 10MB, but the inline display is only about 540px wide — exporting at 540 is sharp enough and less than half the size. If it does not move after upload it was flattened; try a loop under 3 seconds or send WebP instead.',
  '添加方式：先把这个 GIF 存进相册 → 在聊天框点「表情 / 贴纸」→ 找到「添加」或 「+」→ 从相册选这张 GIF。直接从相册当图片发送，平台会压成静态图。':
    'How to add it: save the GIF to your album → tap "Stickers" in the chat box → find "Add" or "+" → pick the GIF from your album. Sending it straight from the album as an image gets flattened by the platform.',

  /* ---------------- 关于页 ---------------- */
  '作者': 'Author',
  '姓名': 'Name',
  '徐鹏': 'Xu Peng',
  '邮箱': 'Email',
  '仓库': 'Repository',
  '项目仓库': 'Repository',
  '地址': 'URL',
  '反馈': 'Feedback',
  '提交 Issue': 'Open an issue',
  '版本': 'Version',
  '构建': 'Build',
  '运行时': 'Runtime',
  '主要能力': 'Key capabilities',
  '技术栈': 'Tech stack',
  '许可与致谢': 'Licenses & credits',
  '开始做一个动图': 'Start making a GIF',
  '支持这个项目': 'Support this project',
  '如果觉得对你有帮助，记得在 GitHub 仓库点个 Star；如果你还想赞助作者，欢迎小额打赏。':
    'If this helped you, please star the repository on GitHub. If you would like to sponsor the author, small donations are welcome.',
  '去 GitHub 点 Star': 'Star it on GitHub',
  '微信扫码，小额打赏': 'Scan with WeChat to donate',
  '微信支付收款码': 'WeChat Pay QR code',
  '图层、关键帧、时间轴都在浏览器里完成；导入 GIF、视频或整个图片文件夹， 叠加文字与小物件后按平台规范导出。':
    'Layers, keyframes and the timeline all run in the browser. Import a GIF, a video or a whole image folder, stack text and stickers on top, then export to platform specs.',
  '图层、关键帧与时间轴，支持文字、形状、图片、矢量小物件与序列素材':
    'Layers, keyframes and a timeline for text, shapes, images, vector stickers and sequence media',
  'GIF / 视频 / 图片文件夹统一导入为序列图层，可继续叠加与打关键帧':
    'GIFs, videos and image folders all import as sequence layers you can stack and keyframe',
  '跨帧共享调色板配合时序抖动，消除 GIF 播放时的颜色闪烁与色带':
    'A shared cross-frame palette with temporal dithering removes color flicker and banding during playback',
  '体积上限二分求解，导出即合规；自研解码器回读像素做 CIEDE2000 质检':
    'Binary search fits the size limit so exports are compliant; an in-house decoder reads pixels back for CIEDE2000 QA',
  '在浏览器里用图层、关键帧和时间轴组装动效，导出环节自动对齐小红书、微信、抖音的尺寸与体积规范，':
    'Assemble motion with layers, keyframes and a timeline in the browser, then export straight to the size and file-size rules of Xiaohongshu, WeChat and Douyin,',
  '并以逐像素色差报告作为验收依据。图像处理全程在本地完成，素材不出浏览器。':
    'backed by a per-pixel color report. All processing happens locally — your media never leaves the browser.',
  // 下面四条是 about.ts / licenses.ts 里用 '+' 拼出来的整段，
  // 渲染处整体传给 tr()，所以键必须是拼接后的完整句子
  '在浏览器里用图层、关键帧和时间轴组装动效，导出环节自动对齐小红书、微信、抖音的尺寸与体积规范，并以逐像素色差报告作为验收依据。图像处理全程在本地完成，素材不出浏览器。':
    'Assemble motion with layers, keyframes and a timeline in the browser, then export straight to the size and file-size rules of Xiaohongshu, WeChat and Douyin — backed by a per-pixel color report. All processing happens locally, so your media never leaves the browser.',
  '高质量编码通道使用的 gifski-wasm 以 AGPL-3.0-or-later 许可分发，纯 JS 备选编码器 gifenc 为 MIT。若将本项目作为网络服务公开部署，按 AGPL 要求需向使用者提供对应的完整源码。闭源商用请自行替换编码器或取得相应授权。':
    'The high-quality channel uses gifski-wasm, distributed under AGPL-3.0-or-later, and the pure-JS fallback encoder gifenc is MIT. If you deploy this project as a public network service, AGPL requires you to offer the complete corresponding source to your users. For closed-source commercial use, replace the encoder or obtain a license.',
  '文字渲染使用系统已安装字体（苹方、微软雅黑、Inter 等回退链），项目不分发任何字体文件，因此不涉及字体授权问题；导出图中的字形版权归各字体厂商所有，商用请确认所用字体已获授权。':
    'Text is rendered with fonts already installed on the system (PingFang, Microsoft YaHei, Inter and fallbacks). The project ships no font files, so no font licensing is involved; glyphs in exported images remain the property of their font vendors — confirm your fonts are licensed before commercial use.',
  'React、Vite、zustand、gifenc、fflate 均为 MIT 许可。项目不收集任何使用数据，也不会上传图片、视频或导出结果。':
    'React, Vite, zustand, gifenc and fflate are all MIT licensed. The project collects no usage data and never uploads your images, videos or exports.',
  'ΔE < 1.0': 'ΔE < 1.0',
  '实测平均色差，低于人眼可辨阈值': 'Measured mean color error, below what the eye can tell',
  '9 类预设': '9 presets',
  '小红书、微信、抖音、通用场景': 'Xiaohongshu, WeChat, Douyin and general use',
  '0 上传': '0 uploads',
  '全部运算在浏览器本地完成': 'Everything runs locally in the browser',
  '高质量编码通道使用的 gifski-wasm 以 AGPL-3.0-or-later 许可分发，':
    'The high-quality channel uses gifski-wasm, distributed under AGPL-3.0-or-later,',
  '纯 JS 备选编码器 gifenc 为 MIT。若将本项目作为网络服务公开部署，':
    'and the pure-JS fallback encoder gifenc is MIT. If you deploy this project as a public network service,',
  '按 AGPL 要求需向使用者提供对应的完整源码。':
    'AGPL requires you to offer the complete corresponding source to your users.',
  '闭源商用请自行替换编码器或取得相应授权。':
    'For closed-source commercial use, replace the encoder or obtain a license.',
  '文字渲染使用系统已安装字体（苹方、微软雅黑、Inter 等回退链），':
    'Text is rendered with fonts already installed on the system (PingFang, Microsoft YaHei, Inter and fallbacks),',
  '项目不分发任何字体文件，因此不涉及字体授权问题；':
    'and the project ships no font files, so no font licensing is involved;',
  '导出图中的字形版权归各字体厂商所有，商用请确认所用字体已获授权。':
    'glyphs in exported images remain the property of their font vendors — confirm your fonts are licensed before commercial use.',
  'React、Vite、zustand、gifenc、fflate 均为 MIT 许可。':
    'React, Vite, zustand, gifenc and fflate are all MIT licensed.',
  '项目不收集任何使用数据，也不会上传图片、视频或导出结果。':
    'The project collects no usage data and never uploads your images, videos or exports.',

  /* ---------------- 首页 ---------------- */
  '高保真 GIF': 'Color-accurate GIF',
  '动画制作与': 'animation and ',
  '平台交付': 'platform delivery',
  '问题成因': 'Why it happens',
  '技术方案': 'How it works',
  '平台规范': 'Platform specs',
  '查看技术方案': 'See how it works',
  '图层、关键帧、时间轴，配合图片文件夹、视频与 GIF 素材导入， 在同一画布上组装动效。':
    'Layers, keyframes and a timeline, plus image folders, video and GIF import — assemble motion on one canvas.',
  '底层以': 'Under the hood, ',
  '跨帧共享调色板': 'a shared cross-frame palette',
  '时序抖动': 'temporal dithering',
  '重建色彩， 导出环节自动对齐小红书、微信、抖音的尺寸与体积规范， 并给出':
    'rebuild the colors. Export aligns to the size and file-size rules of Xiaohongshu, WeChat and Douyin, and reports',
  '逐像素色差报告': 'per-pixel color error',
  '作为验收依据。': ' as the acceptance evidence.',
  '实测平均色差，人眼不可辨': 'Measured mean color error, invisible to the eye',
  '覆盖小红书 / 微信 / 抖音 / 通用场景': 'Covers Xiaohongshu / WeChat / Douyin / general use',
  '全流程本地运算，素材不出内网': 'Fully local processing — media never leaves your network',
  '常规导出': 'Ordinary export',
  '原色引擎': 'ColorTrue engine',
  '同一张渐变图，同样 256 色上限。左侧为单帧中位切分且无抖动，渐变出现可见色带； 右侧经感知空间抖动后，视觉上保持连续。':
    'Same gradient, same 256-color cap. On the left, per-frame median cut without dithering shows visible banding; on the right, perceptual-space dithering keeps it continuous.',
  'GIF 色深损失的成因': 'Why GIFs lose color depth',
  '问题不在 256 色本身，而在量化与抖动策略的选择。以下三点是绝大多数导出工具的通病。':
    'The problem is not the 256 colors — it is how quantization and dithering are done. These three flaws are shared by most exporters.',
  '调色板逐帧重置': 'Palette reset every frame',
  '多数编码器为每一帧单独计算 256 色调色板。相邻帧的主色分布略有变化， 色板便整体偏移，播放时表现为明显的颜色闪烁——观感损失往往大于画质损失本身。':
    'Most encoders compute a separate 256-color palette for every frame. When the color distribution shifts slightly between frames the whole palette moves, which shows up as flicker — and that hurts perception more than the quality loss itself.',
  '量化在 RGB 空间完成': 'Quantized in RGB space',
  '人眼对绿色与亮度敏感，对蓝紫迟钝。按 RGB 欧氏距离切分色板， 会在肤色、天空、品牌色等区域产生可见偏差，同时把色位浪费在人眼无法分辨的差异上。':
    'The eye is sensitive to green and luminance and dull to blue-violet. Splitting the palette by RGB distance produces visible drift in skin tones, skies and brand colors, while wasting slots on differences nobody can see.',
  '抖动策略粗放': 'Crude dithering',
  '为控制体积而关闭抖动，渐变退化为硬色阶；或采用纯随机抖动， 噪声逐帧跳变，动态观感劣于静态色带。':
    'Dithering gets switched off to save bytes, so gradients collapse into hard bands; or pure random dithering is used, and the noise jumps every frame — worse in motion than static banding.',
  '工程实现': 'How it is built',
  '跨帧调色板 + 时序抖动': 'Cross-frame palette + temporal dithering',
  '将整段动画的像素统一统计，生成一张共享色板。抖动噪声施加时间维度约束， 相邻帧的同一像素不会来回跳变，在保留色彩的同时消除闪烁。':
    'Pixels from the whole animation are pooled into one shared palette. Dither noise is constrained over time, so the same pixel does not flip between adjacent frames — color is preserved and flicker disappears.',
  'gifski 引擎': 'gifski engine',
  'Oklab 感知量化': 'Perceptual Oklab quantization',
  '在感知均匀的 Oklab 空间内计算色差与抖动误差，色位优先分配给可被察觉的差异。 灰度、肤色与高饱和渐变的提升最为显著。':
    'Color difference and dither error are computed in perceptually uniform Oklab space, so slots go to differences you can actually see. The gain is largest for grayscale, skin tones and saturated gradients.',
  '感知优先': 'Perception first',
  '逐像素质量验收': 'Per-pixel QA',
  '导出后由内置解码器将 GIF 解回像素，与未压缩的原始渲染帧逐点比对， 输出平均 / 95 分位 / 最差 ΔE2000 与色带指数。画质以数据交付，而非主观判断。':
    'After export an in-house decoder reads the GIF back into pixels and compares them point by point with the uncompressed render, reporting mean / 95th percentile / worst ΔE2000 and a banding index. Quality is delivered as data, not opinion.',
  'ΔE2000 实测': 'Measured ΔE2000',
  '平台规范预设': 'Platform presets',
  '每个预设内含尺寸、帧率、时长与体积上限，导出即合规，无需二次处理。':
    'Each preset carries the size, frame rate, duration and file-size cap — exports are compliant with no extra work.',
  '小红书': 'Xiaohongshu',
  '微信': 'WeChat',
  '抖音': 'Douyin',
  '通用': 'General',
  '透明底': 'Transparent',
  '从现有素材开始': 'Start from what you have',
  '已有的 GIF 可直接导入，也可拖入视频或整个图片文件夹——统一拆成逐帧序列， 在时间轴上叠加文字、小物件与关键帧后重新导出。 重建走高质量通道，避免二次量化带来的累积损失。':
    'Import an existing GIF, or drop in a video or a whole image folder — everything becomes a frame sequence. Stack text, stickers and keyframes on the timeline, then export again. Rebuilding goes through the high-quality channel, so you avoid the compounding loss of a second quantization.',
  '小红书 · 竖版 3:4': 'Xiaohongshu · Portrait 3:4',
  '小红书 · 方图 1:1': 'Xiaohongshu · Square 1:1',
  '小红书群聊 · 300²': 'Xiaohongshu chat · 300²',
  '微信表情 · 240²': 'WeChat sticker · 240²',
  '微信朋友圈 · 540²': 'WeChat Moments · 540²',
  '微信聊天表情 · 320²': 'WeChat chat sticker · 320²',
  '抖音群聊 · 240²': 'Douyin chat · 240²',
  '抖音竖屏 · 9:16 540×960': 'Douyin portrait · 9:16 540×960',
  '高清预览 · 720²': 'HD preview · 720²',
  '笔记内嵌显示宽度约 540px，这个尺寸最清晰又不臃肿（≤10MB）':
    'Posts display at about 540px wide — this size is sharp without being bloated (≤10MB)',
  '封面九宫格用，540×540 兼顾清晰度与体积': 'For cover grids; 540×540 balances sharpness and size',
  '群聊与评论表情，300×300 透明底，动图能保留，体积建议压到 2MB 内':
    'Chat and comment stickers: 300×300 on a transparent background keeps the animation; aim for under 2MB',
  '表情开放平台投稿：透明底、≤500KB、≤3 秒、8~24 帧':
    'Sticker platform submission: transparent, ≤500KB, ≤3 seconds, 8 to 24 frames',
  '朋友圈动图方图显示最完整，540×540 最稳（≤5MB）':
    'Square GIFs display best in Moments; 540×540 is the safest bet (≤5MB)',
  '聊天窗口里最舒服的尺寸，透明底，体积通常 <1MB':
    'The most comfortable size in a chat window, transparent, usually under 1MB',
  '走表情面板发送才能保留动态，单张建议 ≤5MB，2 秒内的短循环最容易过':
    'Only the sticker panel keeps the animation; aim for ≤5MB — loops under 2 seconds pass most easily',
  '视频贴片、口播字幕、直播贴纸用。540×960 在手机全屏下依然清晰，体积只有 1080 宽的四分之一':
    'For video overlays, talking captions and live stickers. 540×960 stays sharp full-screen and costs a quarter of the size of 1080 wide',
  '本地预览与交付源文件，追求画质优先': 'Local preview and delivery masters — quality first',

  /* ---------------- 快捷键面板 ---------------- */
  '播放与时间': 'Playback & time',
  '画布': 'Canvas',

  /* ---------------- 简单版 / 专业版 ---------------- */
  '简单': 'Simple',
  '专业': 'Pro',
  '切换模式': 'Switch mode',
  '三步做出 GIF': 'Three steps to a GIF',
  '加内容': 'Add content',
  '拖动调整': 'Drag to adjust',
  '左侧点一下，或直接拖文件进来': 'Click on the left, or drop files here',
  '在画布上拖动图层，右侧改文字和颜色': 'Drag layers on the canvas; edit text and color on the right',
  '右上角导出，尺寸体积自动合规': 'Export from the top right — size and weight are compliant automatically',
  '左侧加内容：文字、图片、小物件、模板，或直接导入 GIF / 视频':
    'Add content on the left: text, images, stickers, templates, or import a GIF / video',
  '在画布上拖动图层，右侧改文字、颜色和大小':
    'Drag layers on the canvas; edit text, color and size on the right',
  '右上角导出，尺寸、体积、透明底自动合规':
    'Export from the top right — size, weight and transparency are compliant automatically',
  '需要关键帧、动画预设、调色板、画质增强？':
    'Need keyframes, motion presets, the palette or quality enhancement?',
  '切到专业版': 'Switch to Pro',
  '画布还没有内容': 'The canvas is empty',
  '画布还没有内容 · 先加点东西': 'Canvas is empty · add something first',
  '工作台需要较宽的屏幕，建议用电脑浏览器打开；也可以左右滑动使用全部功能':
    'The studio needs a wider screen — a desktop browser is recommended; you can also swipe sideways to reach everything',

  /* ---------------- 自动保存 / 画布设置 ---------------- */
  '已自动保存 {0}': 'Auto-saved {0}',
  '已自动保存 {0}（不含序列素材）': 'Auto-saved {0} (without sequence media)',
  '自动保存失败': 'Auto-save failed',
  '本地存储写入失败（可能是隐私模式或空间已满），请改用「导出 .json」':
    'Could not write to local storage (private mode or full quota) — use "Export .json" instead',
  '改动会自动存到浏览器本地；序列素材（GIF / 视频）无法入档，需重新导入':
    'Changes are saved to this browser automatically; sequence media (GIF / video) cannot be stored and must be re-imported',
  '继续上次工程': 'Resume last project',
  '个图层': 'layers',
  ' · 序列素材需重导': ' · sequence media must be re-imported',
  '尺寸与帧率': 'Size & frame rate',
  '由左侧「平台预设」决定，换预设即可改尺寸和帧率。':
    'Set by the platform preset on the left — switch presets to change size and frame rate.',
  '输出尺寸与画布（{0}×{1}）不一致：内容会等比缩放后居中，四周留边。':
    'Output size differs from the canvas ({0}×{1}): content is scaled to fit and centered, leaving borders.',

  /* ---------------- 弹窗 / 取消编码 / 手机布局 ---------------- */
  '关闭弹窗': 'Close dialog',
  '取消编码': 'Cancel encoding',
  '第 {0}/{1} 轮': 'Pass {0}/{1}',
  '工作台面板': 'Studio panels',
  '属性': 'Properties',
  '手机上用下面的「内容 / 画布 / 属性」切换面板；精细调整建议用电脑浏览器':
    'Use Content / Canvas / Properties below to switch panels on a phone; a desktop browser is better for fine-tuning',
  'PNG / JPG / WebP / AVIF / BMP；动图请用「导入素材」':
    'PNG / JPG / WebP / AVIF / BMP; use "Import media" for animations',
  '调整属性面板宽度': 'Resize the properties panel',
  '左右拖动调整宽度，双击恢复默认': 'Drag to resize, double-click to reset',
  '搜索款式…': 'Search styles…',
  '搜索全部 {0} 款…': 'Search all {0} styles…',
  '搜索款式': 'Search styles',
  '款式分组': 'Style group',
  '全部': 'All',
  '动态效果': 'Motion FX',
  '泡泡、礼花、星光、雪花、纸屑': 'Bubbles, confetti burst, sparkles, snow, confetti bits',
  '泡泡上浮': 'Rising bubbles',
  '礼花爆开': 'Confetti burst',
  '星光闪烁': 'Twinkling stars',
  '雪花飘落': 'Falling snow',
  '彩纸屑': 'Confetti bits',
  '效果': 'Effect',
  '数量': 'Count',
  '大小': 'Size',
  '速度': 'Speed',
  '主辅色交替': 'Alternate two colors',
  '{0} 个关键帧': '{0} keyframes',
  '收起图层轨道': 'Hide layer tracks',
  '展开图层轨道': 'Show layer tracks',
  '拖动调整时间轴高度': 'Drag to resize the timeline',
  '上下拖动调整时间轴高度，双击恢复默认': 'Drag up or down to resize the timeline; double-click to reset',
  '画布放大后可拖动滚动条查看': 'Zoomed in — drag the scrollbars to look around',
  '已放大 · 拖动画布外区域或滚动条查看四周': 'Zoomed in — drag the empty area or the scrollbars to pan around',
  '第 {0} / {1} 帧': 'Frame {0} / {1}',
  '{0} 秒 · 拖动可改时间，双击删除': '{0}s · drag to retime, double-click to delete',
  '还没有图层：从左栏「添加内容」开始': 'No layers yet — start from “Add content” on the left',
  '选中{0}': 'Select {0}',
  '粒子是实时计算的：拖动时间轴任意位置都一致，时长改长会自动多循环几遍，不会重复生成位图。':
    'Particles are computed live: scrubbing is deterministic, longer durations simply loop more times, and no bitmaps are generated.',
  '」的款式': '”',
  'GIF 动图请用「导入素材」，那里才能逐帧保留动画':
    'Use "Import media" for GIFs — that is the only path that keeps every frame',
  '已导入 {0} 张，{1} 张读取失败：{2}': 'Imported {0}, {1} could not be read: {2}',
  '{0} 张读取失败：{1}': '{0} images could not be read: {1}',
  '{0} 张图片读取失败：{1}': '{0} images could not be read: {1}',
  '素材 {0}s 比当前画布 {1}s 长，导入后画布时长会延长到 {2}s，才能完整播完。':
    'The media is {0}s, longer than the current canvas ({1}s); the canvas will extend to {2}s so it can play in full.',
  '素材 {0}s，画布时长保持 {1}s；素材会循环播放，不会被截断。':
    'The media is {0}s; the canvas stays at {1}s and the media loops instead of being cut off.',

  /* ---------------- 使用手册（#help 整页） ---------------- */
  '使用手册': 'User guide',
  '照着做就能出片': 'Follow along and ship a GIF',
  '从选预设到发布到群聊，这份手册覆盖工作台里每一个入口。急着用就从第一节的五步开始，遇到具体问题直接跳「常见问题」。':
    'From picking a preset to posting in a group chat, this guide covers every entry point in the studio. In a hurry, start with the five steps in section one; for a specific problem, jump to FAQ.',
  '直接去工作台': 'Go to the studio',
  '从第一步开始': 'Start with step one',
  '手册目录': 'Guide contents',
  '目录': 'Contents',
  '现在开工': 'Start now',
  '选个预设、加两行字、套个动效，三十秒就有一个能发的 GIF。':
    'Pick a preset, add two lines of text, apply one motion — thirty seconds to a postable GIF.',
  '手册': 'Guide',
  '三分钟做出第一个 GIF': 'Your first GIF in three minutes',
  '不必先读完所有功能。按下面五步就能拿到一个能直接发的 GIF，其余能力等需要时再翻。':
    'You do not need to read everything first. These five steps already get you a GIF you can post; come back for the rest when you need it.',
  '选平台预设': 'Pick a platform preset',
  '左侧「平台预设」决定画布尺寸、帧率、时长和体积上限。选错了后面也能随时换，图层会等比跟着缩放。':
    'The presets on the left set canvas size, frame rate, duration and size cap. You can switch later; layers scale with the new canvas.',
  '加内容或套模板': 'Add content or apply a template',
  '左栏「添加内容」加文字、图片、小物件或动态效果；想省事就按「模板」，一键套一个已经排好版的动效。':
    'Use "Add content" on the left for text, images, stickers or particle FX. In a hurry, open Templates and apply a pre-laid-out animation in one click.',
  '在画布上调整': 'Adjust it on the canvas',
  '直接拖动图层改位置，按住 Shift 靠近中线会自动吸附。文字、颜色、大小都在右侧属性里改。':
    'Drag layers to move them; hold Shift near the center line to snap. Text, color and size all live in the properties panel on the right.',
  '让它动起来': 'Make it move',
  '最省事的是右栏「动画预设」，点一下就生成入场 / 强调 / 出场的关键帧。要精确控制就到时间轴上插帧、拖帧。':
    'The quickest route is the "Motion presets" section on the right: one click generates in / emphasis / out keyframes. For precise control, add and drag keyframes on the timeline.',
  '点右上角「导出 GIF · Ctrl+E」。编码完会给出实测色差报告，确认体积在平台上限内，下载即可。':
    'Hit "Export GIF · Ctrl+E" in the top-right corner. When encoding finishes you get a measured color-difference report; check the size is under the platform cap and download.',
  '默认是「简单版」：只有加内容、画布、导出这几步，时间轴只留播放和进度。需要关键帧、动画预设、调色板和画质增强时，切到「专业版」——两种模式共用同一份工程，来回切不会丢东西。':
    'The default is Simple mode: just add content, canvas and export, with a timeline limited to playback and progress. Switch to Pro when you need keyframes, motion presets, the palette or image enhancement — both modes share one project, so nothing is lost when switching back and forth.',
  '界面分区': 'The workspace at a glance',
  '整个工作台是五块：顶栏、左栏、画布、时间轴、右栏。先认位置，后面对照手册找入口就快了。':
    'The studio has five parts: top bar, left panel, canvas, timeline and right panel. Learn the layout first and finding an entry point later is quick.',
  '区域': 'Area',
  '位置': 'Position',
  '主要用途': 'What it does',
  '顶栏': 'Top bar',
  '页面最上方': 'Very top',
  '撤销 / 重做、工程菜单、模板、导入素材、语言与简单 / 专业切换、导出 GIF':
    'Undo / redo, project menu, templates, import media, language and Simple / Pro switch, export GIF',
  '左栏': 'Left panel',
  '最左侧': 'Far left',
  '平台预设、添加内容（基础 / 小物件）、图层列表、素材库':
    'Platform presets, add content (basic / stickers), layer list, asset library',
  '中间上方': 'Center, above',
  '所见即所得的预览；拖动图层、缩放、平移都在这里':
    'WYSIWYG preview; dragging layers, zooming and panning happen here',
  '画布下方': 'Below the canvas',
  '播放、进度、关键帧与每层一条轨道；高度可以拖':
    'Playback, progress, keyframes and one track per layer; the height is draggable',
  '右栏': 'Right panel',
  '最右侧': 'Far right',
  '选中图层时的属性；没选中时显示画布设置与当前帧色彩':
    'Properties of the selected layer; with nothing selected, canvas settings and current-frame colors',
  '三栏之间各有一条分隔条：往左拖右栏变宽，往上拖时间轴变高。两处尺寸都会记住，双击或按 Home 恢复默认。':
    'Each column has a divider: drag left to widen the right panel, drag up to raise the timeline. Both sizes are remembered; double-click or press Home to reset.',
  '陌生的是「图层」和「时间轴」的关系：左栏列表里每一层，在时间轴上就是一条轨道。选哪层，右栏就显示哪层的属性。':
    'The one relationship worth learning: every layer in the left list is a track on the timeline, and selecting a layer swaps the right panel to its properties.',
  '画布左上角的「已选 · 名称」标签会一直提示当前选中了谁，避免改了半天的属性其实作用在别的一层上。':
    'The "Selected · name" tag at the top-left of the canvas always shows what is selected, so you never tune the wrong layer.',
  '预设就是导出规范：尺寸、帧率、默认时长、体积上限和背景一起定好，导出即合规，不用二次处理。':
    'A preset is the export spec: size, frame rate, default duration, size cap and background fixed together, so exporting is already compliant.',
  '预设': 'Preset',
  '默认时长': 'Default duration',
  '3 秒': '3 s',
  '2 秒': '2 s',
  '4 秒': '4 s',
  '抖音竖屏 · 9:16': 'Douyin vertical · 9:16',
  '尺寸和帧率由预设决定，画布设置里只读显示、不能改——导出只认预设那一套值，留两个「看起来能改其实没用」的输入框只会让人反复试。要换尺寸就换预设；时长和背景在画布设置里调。':
    'Size and frame rate come from the preset and are read-only in canvas settings — export only uses those values, and editable-but-ignored inputs would just invite trial and error. Change the preset to change size; duration and background are adjustable in canvas settings.',
  'GIF 的收益随分辨率快速递减：240 见方的表情 200KB 就有 256 色，1080 见方要 4MB 还是 256 色，手机上还看不出区别。':
    'GIF gains fall off fast with resolution: a 240px sticker at 200KB already holds 256 colors, while 1080px needs 4MB for the same 256 colors and looks identical on a phone.',
  '透明底预设只支持 1bit alpha，边缘会有锯齿，给主体加描边最稳。':
    'Transparent presets support 1-bit alpha only, so edges can look jagged — a stroke around the subject is the safest fix.',
  '左栏「添加内容」有六个入口，加进来的都是普通图层，能继续改、能叠、能打关键帧。':
    '"Add content" on the left has six entries, and everything added becomes an ordinary layer you can edit, stack and keyframe.',
  '文字：右侧可改内容、字号、字重（300–900）、颜色、对齐、行高、字距，可加描边与文字底色；「打字机动画」能让文字逐字出现。':
    'Text: content, size, weight (300–900), color, alignment, line height and letter spacing on the right, plus stroke and text background; "typewriter" reveals it character by character.',
  '图片：一次可选多张，每张一个图层。只收静态图（PNG / JPG / WebP / AVIF / BMP），动图请走「导入素材」。':
    'Image: pick several at once, one layer each. Static formats only (PNG / JPG / WebP / AVIF / BMP); use "Import media" for animation.',
  '形状：矩形 / 圆形 / 三角（仅专业版），右侧改宽高、填充与圆角。':
    'Shape: rectangle / ellipse / triangle (Pro only); width, height, fill and radius on the right.',
  '小物件：39 件矢量图形，分五组、可按名字搜；放大到任何输出尺寸都不糊，也不占帧内存。':
    'Stickers: 39 vector shapes in five groups, searchable by name; crisp at any output size and no frame memory.',
  '动态效果：泡泡、礼花、星光、雪花、纸屑五种粒子，数量、大小、速度、双色都能调。':
    'Particle FX: five effects — bubbles, burst, sparkles, snow, confetti — with count, size, speed and two-color control.',
  '导入素材：GIF / 视频 / 整个图片文件夹，统一拆成逐帧序列图层。':
    'Import media: GIF, video or a whole image folder, all normalized into one frame-sequence layer.',
  '空画布上有四个快捷入口（加文字 / 加小物件 / 套用模板 / 导入素材），也可以把图片、视频、GIF 直接拖到画布上。拖入多张图片时每张一个图层，想做逐帧动画请走「导入素材」里的文件夹入口。':
    'The empty canvas offers four shortcuts (add text / sticker / template / import media), and you can drop images, videos or GIFs straight onto it. Dropping several images makes one layer each; for frame-by-frame animation use the folder entry under Import media.',
  '小物件与动态效果': 'Stickers and particle FX',
  '这两类是「自己会画」的图层：小物件是矢量图形，粒子是时间的纯函数，两者都不吃位图内存。':
    'Both draw themselves: stickers are vector shapes, particles are a pure function of time, and neither consumes bitmap memory.',
  '换款式：选中后右栏「换个款式」按分组翻，或直接搜名字。换款式只换图形，尺寸、双色和已套的动画全部保留。':
    'Swap style: after selecting, page through "Swap style" groups on the right or search by name. Only the shape changes — size, colors and applied animation stay.',
  '双色：主色 / 辅色两个取色器。跟随品牌色的款式会同步到你的双色，云朵、爱心这类保留自己的默认配色，才好分辨。':
    'Two colors: primary / secondary pickers. Brand-following styles sync to your pair, while clouds and hearts keep their own default palette so they stay recognizable.',
  '常用搭配：对称双云夹在人像或文字两侧；害羞斜线与腮红表达害羞；胶带做手帐风；光环配直播引导。':
    'Common pairings: symmetric clouds flanking a portrait or headline; shy slashes plus blush for embarrassment; tape for a journal look; a halo for live-stream promos.',
  '粒子换效果：右栏「效果」五个按钮，切换时数量、尺寸、配色会按新效果的默认值重置，位置与关键帧保留。':
    'Switching particle effect: the five buttons under "Effect" reset count, size and colors to that effect\u2019s defaults while keeping position and keyframes.',
  '粒子和关键帧可以叠加：整层的位移、缩放、旋转照常生效，导出时逐帧计算，不需要生成位图，所以任意时长、任意帧率都清晰。':
    'Particles stack with keyframes: layer move, scale and rotate still apply, computed per frame at export with no bitmaps, so any duration and frame rate stay sharp.',
  '16 个模板都是普通图层搭出来的，套用后每一条都能继续改——不是一张不能动的图。':
    'All 16 templates are built from ordinary layers, so every piece stays editable after applying — not a frozen image.',
  '入口：专业版在顶栏「模板」，简单版在左栏「添加内容 → 模板」。':
    'Where: "Templates" in the top bar in Pro, or "Add content → Templates" in Simple.',
  '分类：文字动效 / 信息卡 / 表情 / 封面 / 直播引导 / 口播字幕 / 图文卡点。筛选条第一条「抖音」把 10 个抖音向模板单独列出。':
    'Categories: text motion / info card / sticker / cover / live promo / caption / feed beat. The first filter, "Douyin", lists the 10 Douyin-oriented templates on their own.',
  '缩略图走真实渲染：看到的排版、配色、停住的时刻，就是套用后得到的那一帧。':
    'Thumbnails use the real render pipeline: the layout, colors and frozen moment you see are the frame you get.',
  '套用会用模板自带的预设重建画布，整件事只推一条撤销，并跳到动画中段，不会停在入场前的空白画面。':
    'Applying rebuilds the canvas with the template\u2019s own preset, pushes a single undo step and jumps to the middle of the animation instead of the blank pre-entrance frame.',
  '模板与当前预设不同时，卡片上标「换预设」；表情模板需要透明底，在实心背景预设下会标「需透明底」并变灰。':
    'When a template\u2019s preset differs from yours the card says "Changes preset"; sticker templates need transparency, so on a solid background they are dimmed and marked "Needs transparency".',
  '套用后就是普通图层：改字号、换色、删元素、拖关键帧都可以，也能在它上面继续叠东西。':
    'After applying they are ordinary layers: change fonts, recolor, delete parts, drag keyframes, and stack more on top.',
  'GIF、视频、图片文件夹三种来源都会归一成同一种「序列图层」，所以导入后的行为和普通图层完全一致。':
    'GIF, video and image folders all normalize into one "sequence layer", so it behaves exactly like a normal layer afterwards.',
  '来源': 'Source',
  '支持': 'Supports',
  '处理方式': 'How it is handled',
  '逐帧解码成像素序列，保留原帧延迟': 'Decoded frame by frame into pixels, keeping original frame delays',
  'MP4 / WebM / MOV 等': 'MP4 / WebM / MOV and more',
  '静音播放逐帧采样，帧率 4–25（默认 12），最长取前 10 秒（默认 3 秒）':
    'Plays muted and samples frames, 4–25 fps (default 12), up to the first 10 s (default 3 s)',
  '图片文件夹': 'Image folder',
  '2 张以上图片': '2+ images',
  '按文件名自然排序成逐帧序列': 'Sorted naturally by filename into a frame sequence',
  '导入后能叠文字与小物件、能套动画预设、能打关键帧、能换预设等比缩放，也能复制和撤销。':
    'Once imported you can stack text and stickers, apply motion presets, keyframe it, switch presets with proportional scaling, duplicate it and undo.',
  '时长不会被悄悄截断：素材比画布短就循环铺满，比画布长才延长画布，并明确告诉你延长到多少。':
    'Duration is never silently cut: shorter media loops to fill the canvas, longer media extends the canvas and tells you the new length.',
  '内存有预算：导入约 160MB，超出会按间隔抽稀并写清丢了多少帧；导出另算 256MB 帧缓存。':
    'Memory is budgeted: about 160MB for import — beyond that frames are thinned at intervals and the drop count is reported; export has its own 256MB frame cache.',
  '视频和文件夹都能选「仅首帧」，只取第一帧当静态图。':
    'Video and folders both offer "First frame only" to take a single still.',
  '画质增强：素材发虚开「锐化」，透明边缘有锯齿开「边缘平滑」。两者都不改原始帧，只影响显示与导出。':
    'Image enhancement: "Sharpen" for soft footage, "Edge smooth" for jagged transparency. Neither alters source frames; both affect display and export.',
  '旧 GIF 的色深已经丢了，重编码只能避免「再掉一次」；想真正改善就换更高分辨率的源素材。':
    'An old GIF has already lost its color depth; re-encoding only avoids losing more. Real improvement needs a higher-resolution source.',
  '画布：拖动、缩放与滚动': 'Canvas: drag, zoom, scroll',
  '画布默认按可视区自动适应。放大是为了看细节，能滚是为了不被裁。':
    'The canvas auto-fits the viewport. Zoom in to inspect detail; scroll so nothing gets clipped.',
  '拖动图层：在画布上直接拖。按住 Shift 靠近中线会自动吸附。':
    'Move layers: drag directly on the canvas. Hold Shift near the center line to snap.',
  '选中：点画布上的图层或左栏图层列表都行；选中后画布左上角会标「已选 · 名称」。':
    'Select: click a layer on the canvas or in the left list; the "Selected · name" tag appears at the top-left.',
  '缩放：工具栏从左到右是 − / 倍率 / + / 适应。点倍率数字直接回到 100%（一个画布像素对屏幕一个像素）。':
    'Zoom: the toolbar reads − / factor / + / Fit from left to right. Clicking the factor jumps back to 100% (one canvas pixel per screen pixel).',
  'Ctrl + 滚轮：在画布区按住 Ctrl 滚动即可缩放，以鼠标位置为中心。':
    'Ctrl + wheel: hold Ctrl and scroll over the canvas to zoom around the cursor.',
  '放大后看四周：画布超出可视区时工具栏出现「可滚动查看」，拖滚动条或拖画布外的空白区域都能平移；状态栏也会提示。':
    'Seeing beyond when zoomed: if the canvas exceeds the viewport the toolbar shows "Scroll to view" — drag the scrollbars or the empty area outside the canvas to pan; the status bar hints too.',
  '拖动画布外的空白区域 = 平移视野；拖动画布本身 = 移动图层。两者不会混。':
    'Dragging empty space outside the canvas pans the view; dragging the canvas itself moves layers. The two never mix.',
  '参考线：点工具栏「参考线」显示安全区与中线，排版对齐全靠它。':
    'Guides: the "Guides" toolbar button shows the safe area and center lines — the basis for alignment.',
  '时间轴与关键帧': 'Timeline and keyframes',
  '每层一条轨道；关键帧决定这一层在某个时刻的样子。时间轴高度可以拖，层多的时候能一次看全。':
    'One track per layer; keyframes define how a layer looks at a given moment. The timeline height is draggable, so many layers fit at once.',
  '播放与逐帧：▶ 播放，空格也能播放 / 暂停；← → 逐帧前后移动。':
    'Play and step: ▶ to play, Space to play / pause, ← → to step one frame at a time.',
  '读数：左边是秒数，右边是「第 N / 共 M 帧」。点时间轴会吸附到整帧，导出按帧取，位置一定对得上。':
    'Readout: seconds on the left, "frame N of M" on the right. Clicking the timeline snaps to a whole frame, and export samples whole frames, so positions always line up.',
  '插关键帧：选中图层后点「◆ 插帧」或按 K；也可以直接点该层轨道空白处，在当前位置插一帧。':
    'Add a keyframe: select a layer and click "◆ Keyframe" or press K; you can also click empty space on that layer\u2019s track to insert one at the playhead.',
  '拖动改时间：左右拖菱形标记即可改时间，一次拖动只留一条撤销；双击标记删除。':
    'Retime: drag the diamond left or right — one drag is one undo step; double-click the diamond to delete it.',
  '多轨：每层一条轨道，有动画的层排在前面。首帧到末帧之间铺一条淡带，一眼看出这段时间有动画。':
    'Multi-track: one track per layer, animated layers first. A faint band runs from the first to the last keyframe so animated spans are obvious.',
  '轨道区折叠：时间轴右上角 ⌃ / ⌄ 收起或展开，状态会记住。':
    'Collapsing the track area: the ⌃ / ⌄ control at the top-right of the timeline folds or unfolds it, and the state is remembered.',
  '时间轴高度：拖时间轴上边缘那条细把手，往上拖变高、往下拖变矮；双击或按 Home 恢复默认，方向键 ±24px。拖高后轨道区会一次展开更多层，高度也会记住。':
    'Timeline height: drag the thin handle on its top edge up to grow, down to shrink; double-click or press Home to reset, arrow keys move it ±24px. Taller means more tracks visible at once, and the height is remembered.',
  '同一把尺子：刻度、进度条、轨道、播放头共用一套坐标，关键帧的位置永远等于该时间在进度条上的位置。':
    'One ruler: the ticks, progress bar, tracks and playhead share a single coordinate space, so a keyframe always sits exactly at that time on the progress bar.',
  '动画预设与数值变换': 'Motion presets and numeric transforms',
  '不想手动插帧就用预设，想精确控制就打开「变换与动画」。':
    'Use presets when you do not want to keyframe by hand; open "Transform & animation" to control it precisely.',
  '动画预设：入场（淡入 / 上滑 / 左滑 / 放大进入）、强调（弹出）、持续（呼吸 / 漂浮 / 摇摆 / 旋转 / 闪烁）、出场（淡出 / 缩小消失）。':
    'Motion presets: in (fade / slide up / slide left / zoom in), emphasis (pop), loop (breathe / float / sway / spin / blink), out (fade out / shrink away).',
  '点一下即套用，会按当前画布时长生成关键帧，并替换这一层原有的关键帧；想保留旧动画就先复制图层。':
    'One click applies them, generating keyframes for the current canvas duration and replacing this layer\u2019s existing keyframes; duplicate the layer first to keep the old animation.',
  '变换与动画：X / Y / 缩放 / 旋转 / 不透明度。有关键帧时改的是最近的那个关键帧，没有时改基础值。':
    'Transform & animation: X / Y / scale / rotation / opacity. With keyframes it edits the nearest one; without, it edits the base value.',
  '关键帧列表：每个时间点一条，双击删除。想改某帧的样子，先把播放头挪到它附近。':
    'Keyframe list: one row per time point, double-click to delete. To change a frame\u2019s look, move the playhead near it first.',
  '撤销语义：一次拖动只留一条历史，按一次 Ctrl+Z 就回到拖动前，不用连按。':
    'Undo semantics: one drag is one history entry, so a single Ctrl+Z returns to before the drag.',
  '属性面板': 'Properties panel',
  '右栏按图层类型变内容。每个分组都能折叠，收起状态会记住。':
    'The right panel changes with the layer type. Every group collapses, and the collapsed state is remembered.',
  '可调项': 'What you can adjust',
  '内容、字号、字重、颜色、对齐、行高、字距、描边、文字底色、打字机动画（0–3 秒）':
    'Content, size, weight, color, alignment, line height, letter spacing, stroke, text background, typewriter (0–3 s)',
  '显示宽度、圆角': 'Display width, corner radius',
  '形状': 'Shape',
  '宽、高、填充色、圆角': 'Width, height, fill, corner radius',
  '尺寸、主色 / 辅色、换个款式': 'Size, primary / secondary color, swap style',
  '效果、数量（1–80）、大小、速度（0.2–3×）、主辅色交替、泡泡描边':
    'Effect, count (1–80), size, speed (0.2–3×), alternate two colors, bubble stroke',
  '序列（GIF / 视频 / 帧）': 'Sequence (GIF / video / frames)',
  '显示宽度、圆角、循环起点、锐化、边缘平滑': 'Display width, corner radius, loop start, sharpen, edge smooth',
  '画布（未选中图层时）': 'Canvas (no layer selected)',
  '时长（0.5–10 秒）、背景（透明 / 纯色 / 线性 / 径向）、渐变角度':
    'Duration (0.5–10 s), background (transparent / solid / linear / radial), gradient angle',
  '右栏太窄时，把画布和右栏之间的分隔条往左拖；双击或按 Home 恢复默认宽度。':
    'If the right panel feels narrow, drag the divider between canvas and panel to the left; double-click or press Home to reset the width.',
  '「当前帧色彩」显示这一帧用得最多的颜色，并给出「这些颜色会直接写进 GIF」的提示，用来提前判断会不会掉色。':
    '"Current frame colors" lists the most-used colors in this frame and notes that they are written into the GIF — a quick way to predict color loss.',
  '简单版只保留内容 / 颜色 / 大小；动画预设、变换数值、关键帧列表、调色板都在专业版。':
    'Simple keeps only content / color / size; motion presets, numeric transforms, the keyframe list and the palette live in Pro.',
  '导出与质检': 'Export and quality check',
  '导出不只是「存文件」：它按预设编码、按体积上限自动求解，并把 GIF 解码回来逐像素比对。':
    'Export is more than "save a file": it encodes to the preset, auto-solves for the size cap, and decodes the GIF back for a pixel-by-pixel comparison.',
  '入口：右上角「导出 GIF · Ctrl+E」，或顶栏主按钮。':
    'Where: "Export GIF · Ctrl+E" at the top-right, or the primary button in the top bar.',
  '编码器：gifski 高保真（推荐，跨帧共享调色板 + 时序抖动，每帧可用上千色）；gifenc 极速（草稿预览）；gifenc 小体积（限制 128 色，用来硬压上限）。':
    'Encoder: gifski high fidelity (recommended; cross-frame shared palette plus temporal dithering, thousands of colors per frame); gifenc fast (draft preview); gifenc small (capped at 128 colors, for forcing a size limit).',
  '质量：默认 85。实测 85 相对 90 体积小约三成、速度快一倍，而平均色差仍在人眼不可辨的范围内。':
    'Quality: 85 by default. Measured against 90 it is about 30% smaller and twice as fast, while average color difference stays below human perception.',
  '输出尺寸默认跟画布走。手动改到与画布不一致时，内容会等比缩放后居中、四周留边，面板会明确警告。':
    'Output size follows the canvas by default. If you set it differently, content scales proportionally, centers with margins, and the panel warns you clearly.',
  '自动压到上限：勾上后二分搜索质量 / 色数 / 帧率，最多 7 轮，进度里会标「第 N/7 轮」，不是卡死循环。':
    'Auto-fit under the cap: searches quality / colors / frame rate for up to 7 passes; progress shows "pass N/7" so it never looks stuck.',
  '取消：编码中关闭按钮会变成「取消编码」，进度条下也有一个。取消是真的停，后台 Worker 会被终止。':
    'Cancel: while encoding the close button becomes "Cancel encoding", and there is another under the progress bar. Cancelling really stops — the background worker is terminated.',
  '尺寸过大时按钮会直接禁用并给出建议：把尺寸降到 720 以内，或把帧率 / 时长调小。':
    'If the size is too large the button is disabled with a suggestion: drop below 720, or reduce frame rate / duration.',
  '报告指标': 'Report metric',
  '含义': 'Meaning',
  '怎么读': 'How to read it',
  '实际导出大小': 'Actual file size',
  '不超过预设上限；绿点表示还有余量，红点表示超了':
    'Under the preset cap; a green dot means headroom, red means over',
  '平均 ΔE': 'Average ΔE',
  '整帧平均色差': 'Average color difference over the frame',
  '<1 人眼不可分辨；1–3 细看可察觉；>3 明显偏色':
    '<1 indistinguishable; 1–3 visible on close look; >3 clearly off',
  '大面积观感': 'Wide-area appearance',
  '<2 好；2–5 留意；>5 说明大面积偏色': '<2 good; 2–5 watch; >5 wide areas are off',
  '单个像素最差': 'Worst single pixel',
  '<4 好；4–8 留意；只有大面积高误差才算真问题':
    '<4 good; 4–8 watch; only wide-area error is a real problem',
  '渐变台阶的严重程度': 'Severity of gradient stepping',
  '<18 平滑；18–40 留意；>40 明显色带': '<18 smooth; 18–40 watch; >40 visible banding',
  '编码实际用到多少色': 'Colors actually used by the encoder',
  '越接近 256 越细腻；明显偏低通常是被体积上限压下来的':
    'Closer to 256 is finer; a low count usually means the size cap forced it down',
  '报告不是估算：编码完会把 GIF 解码回像素，按每帧真实时间戳重新渲染基准帧，逐个像素算 CIEDE2000，并剔除半透明边缘这类无意义的比较。所以平均 ΔE 小于 1 时，可以直接当成「人眼看不出差别」。':
    'The report is not an estimate: after encoding, the GIF is decoded back to pixels, baseline frames are re-rendered at each frame\u2019s real timestamp, CIEDE2000 is computed per pixel, and meaningless comparisons such as semi-transparent edges are excluded. So an average ΔE under 1 means the difference is invisible.',
  '工程保存与恢复': 'Saving and restoring projects',
  '改动会自动存到浏览器本地；换机器或备份走 .json。':
    'Changes save to the browser automatically; use .json to move to another machine or back up.',
  '自动保存：改动停手约 1.2 秒自动落盘，顶栏显示「已自动保存 HH:MM」；切到后台或关页面时会再兜底存一次。':
    'Autosave: about 1.2 s after you stop, the project is written and the top bar shows "Saved HH:MM"; switching away or closing the page saves once more.',
  '空画布不自动存：避免一进工作台就把上一次的好工程覆盖掉。':
    'An empty canvas is never autosaved, so entering the studio cannot overwrite your previous good project.',
  '有没落盘的改动时关标签页 / 刷新会弹确认，不会默默丢掉。':
    'Closing the tab or reloading with unsaved changes asks for confirmation instead of dropping them silently.',
  '继续上次的工程：首页有「继续上次工程」，进工作台后也可以用「工程 ▾ → 恢复上次保存」。':
    'Resume: the home page offers "Resume last project", and in the studio "Project ▾ → Restore last save" works too.',
  '导出 .json / 打开 .json：换机器和备份用。GIF、视频、图片序列的帧无法写进 json，恢复后要重新导入，提示会写明这一点。':
    'Export / open .json: for moving machines and backups. GIF, video and image-sequence frames cannot be written into json and must be re-imported; the prompt says so.',
  '本地存储写不进去（隐私模式或空间满）会如实报错，并建议改用「导出 .json」，不会假报成功。':
    'If local storage fails (private mode or full), it reports the failure and suggests "Export .json" instead of pretending to succeed.',
  '发布到平台': 'Publishing to platforms',
  '导出的就是标准 GIF 文件，但群聊里必须以「表情」的方式添加，否则平台会把它转成静态图。':
    'What you export is a standard GIF, but in chats it must be added as a sticker, otherwise the platform turns it into a still image.',
  '场景': 'Scenario',
  '做法': 'How to do it',
  '小红书群聊 / 评论': 'Xiaohongshu group chat / comments',
  '存相册 → 聊天框「表情」→ 添加自定义表情 → 选这张 GIF':
    'Save to album → "Stickers" in the chat box → add a custom sticker → pick this GIF',
  '抖音群聊 / 私信': 'Douyin group chat / DMs',
  '同上，走表情面板；直接发图文作品会被压成静态封面':
    'Same, via the sticker panel; posting it as a feed item compresses it to a static cover',
  '微信表情开放平台': 'WeChat sticker open platform',
  '240×240、透明底、≤500KB、≤3 秒；一套 8~24 张，须全部动态或全部静态':
    '240×240, transparent, ≤500KB, ≤3 s; 8–24 stickers per set, all animated or all static',
  '视频贴片': 'Video overlay',
  '用抖音竖屏预设导出透明底 GIF，拖进剪映直接叠在画面上':
    'Export a transparent GIF with the Douyin vertical preset and drop it onto your footage in CapCut',
  '从相册当图片直接发会被压成静帧，这是平台行为，和文件本身无关。':
    'Posting it from the album as a photo compresses it to a still — a platform behavior, not a problem with the file.',
  '预设给的尺寸是表情面板的实际显示大小，做更大只是白占体积，加载更慢、更容易被转静态。':
    'The preset size is the sticker panel\u2019s actual display size; going bigger only wastes bytes, loads slower and is more likely to be converted to static.',
  '抖音竖屏预设导出后要保持透明底；若发布成图文，平台会把 GIF 转成静帧，动态只在视频里保留。':
    'Keep the transparent background from the Douyin vertical preset; if you publish it as a feed post the platform converts GIFs to stills, and motion survives only in video.',
  '快捷键': 'Keyboard shortcuts',
  '在画布或时间轴上操作时生效；输入框里打字不会触发。':
    'Active while working on the canvas or timeline; typing in an input field does not trigger them.',
  '跳到开头 / 结尾（焦点在时间轴上时）': 'Jump to start / end (when the timeline has focus)',
  '在当前位置插入关键帧（专业版）': 'Insert a keyframe at the playhead (Pro)',
  '显示 / 关闭快捷键面板': 'Show / hide the shortcut panel',
  '工作台里按 ? 随时唤出这张表。面板打开期间，后台的全局快捷键全部让路——在导出面板里按 Delete 不会删掉背后选中的图层。':
    'Press ? anywhere in the studio to bring up this list. While an overlay is open, global shortcuts stand aside — pressing Delete in the export panel will not delete the layer behind it.',
  '常见问题': 'FAQ',
  '下面几条是最常遇到的「看起来坏了、其实是机制」的情况。':
    'The most common "looks broken but is actually by design" cases.',
  '导出的 GIF 发出去不动了': 'The exported GIF stops moving once posted',
  '平台把它当静态图处理了。群聊要走「表情 / 贴纸」面板添加；正文里不动就改成 3 秒内的短循环，或改发视频。':
    'The platform treated it as a still image. In chats add it through the sticker / emoji panel; if it freezes in a post, shorten the loop to under 3 s or post a video instead.',
  '颜色还是有点偏': 'Colors still look slightly off',
  '看报告里的平均 ΔE：小于 1 已经是人眼不可辨。GIF 只有 256 色，不可能无损；想再准一点把质量提到 90，代价是体积和耗时。':
    'Check the average ΔE: under 1 is already imperceptible. GIF has only 256 colors and cannot be lossless; raising quality to 90 helps a little at the cost of size and time.',
  '放大后画布好像被裁了': 'The canvas looks cropped after zooming',
  '那是「能滚」，不是被裁。拖滚动条，或拖画布外的空白区域查看四周；点「适应」回到整幅可见。':
    'That is scrolling, not cropping. Drag the scrollbars, or drag the empty area outside the canvas to inspect the edges; "Fit" brings the whole canvas back.',
  '边缘有锯齿': 'Jagged edges',
  'GIF 只支持 1bit 透明。给主体加描边，或换成不透明背景的预设；序列素材还可以开「边缘平滑」。':
    'GIF supports only 1-bit transparency. Add a stroke to the subject, or switch to a preset with an opaque background; sequence media can also enable "Edge smooth".',
  '导出按钮点不动': 'The export button is disabled',
  '要么画布上没有可见图层，要么输出尺寸太大（帧缓存超过 256MB）。加内容，或把尺寸 / 帧率 / 时长调小。':
    'Either no visible layer on the canvas, or the output is too large (frame cache over 256MB). Add content, or reduce size / frame rate / duration.',
  '导入的 GIF 只剩一帧': 'The imported GIF has only one frame',
  '「图片」按钮只收静态图，浏览器会把 GIF 首帧当静态图塞进来。动图请用「导入素材」，那里才会逐帧解码。':
    'The "Image" button accepts stills only, and the browser feeds it the GIF\u2019s first frame. Use "Import media" for animation — that path decodes every frame.',
  '在手机上太挤': 'It feels cramped on a phone',
  '900px 以下会切成「内容 / 画布 / 属性」三块，一次显示一块。精细调整（关键帧、数值、时间轴高度）建议用电脑浏览器。':
    'Below 900px the studio splits into content / canvas / properties, one at a time. Fine-tuning (keyframes, numbers, timeline height) is better on a desktop browser.',
  '刷新后工程好像少东西': 'Something seems missing after a reload',
  'GIF / 视频 / 图片序列的帧无法写进本地存档，恢复后需要重新导入；文字、形状、小物件、粒子都在。提示里会写明「不含序列素材」。':
    'Frames of GIF / video / image sequences cannot be written into the local save and must be re-imported; text, shapes, stickers and particles are all there. The prompt notes "sequence media not included".',
};
