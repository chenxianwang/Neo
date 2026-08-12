/* Neo — all the learning content lives here.
   Add words freely: {w: english, zh: chinese, e: emoji}.
   Everything else in the app reads from these tables. */

const TOPICS = [
  {
    id: 'animals', name: 'Animals', zh: '动物', emoji: '🐾', color: '#ff8a3d',
    words: [
      { w: 'cat', zh: '猫', e: '🐱' }, { w: 'dog', zh: '狗', e: '🐶' },
      { w: 'bird', zh: '鸟', e: '🐦' }, { w: 'fish', zh: '鱼', e: '🐟' },
      { w: 'rabbit', zh: '兔子', e: '🐰' }, { w: 'bear', zh: '熊', e: '🐻' },
      { w: 'tiger', zh: '老虎', e: '🐯' }, { w: 'lion', zh: '狮子', e: '🦁' },
      { w: 'elephant', zh: '大象', e: '🐘' }, { w: 'monkey', zh: '猴子', e: '🐵' },
      { w: 'panda', zh: '熊猫', e: '🐼' }, { w: 'horse', zh: '马', e: '🐴' },
      { w: 'cow', zh: '牛', e: '🐮' }, { w: 'pig', zh: '猪', e: '🐷' },
      { w: 'duck', zh: '鸭子', e: '🦆' }, { w: 'frog', zh: '青蛙', e: '🐸' },
      { w: 'bee', zh: '蜜蜂', e: '🐝' }, { w: 'turtle', zh: '乌龟', e: '🐢' }
    ]
  },
  {
    id: 'food', name: 'Food', zh: '食物', emoji: '🍎', color: '#ff5d73',
    words: [
      { w: 'apple', zh: '苹果', e: '🍎' }, { w: 'banana', zh: '香蕉', e: '🍌' },
      { w: 'grape', zh: '葡萄', e: '🍇' }, { w: 'watermelon', zh: '西瓜', e: '🍉' },
      { w: 'strawberry', zh: '草莓', e: '🍓' }, { w: 'bread', zh: '面包', e: '🍞' },
      { w: 'milk', zh: '牛奶', e: '🥛' }, { w: 'egg', zh: '鸡蛋', e: '🥚' },
      { w: 'rice', zh: '米饭', e: '🍚' }, { w: 'noodles', zh: '面条', e: '🍜' },
      { w: 'cake', zh: '蛋糕', e: '🍰' }, { w: 'cookie', zh: '饼干', e: '🍪' },
      { w: 'ice cream', zh: '冰淇淋', e: '🍦' }, { w: 'juice', zh: '果汁', e: '🧃' },
      { w: 'carrot', zh: '胡萝卜', e: '🥕' }, { w: 'tomato', zh: '西红柿', e: '🍅' },
      { w: 'cheese', zh: '奶酪', e: '🧀' }, { w: 'corn', zh: '玉米', e: '🌽' }
    ]
  },
  {
    id: 'colors', name: 'Colors', zh: '颜色', emoji: '🎨', color: '#8b5cf6',
    words: [
      { w: 'red', zh: '红色', e: '🟥' }, { w: 'blue', zh: '蓝色', e: '🟦' },
      { w: 'yellow', zh: '黄色', e: '🟨' }, { w: 'green', zh: '绿色', e: '🟩' },
      { w: 'orange', zh: '橙色', e: '🟧' }, { w: 'purple', zh: '紫色', e: '🟪' },
      { w: 'brown', zh: '棕色', e: '🟫' }, { w: 'black', zh: '黑色', e: '⬛' },
      { w: 'white', zh: '白色', e: '⬜' }, { w: 'pink', zh: '粉色', e: '🌸' }
    ]
  },
  {
    id: 'numbers', name: 'Numbers', zh: '数字', emoji: '🔢', color: '#0ea5e9',
    words: [
      { w: 'one', zh: '一', e: '1️⃣' }, { w: 'two', zh: '二', e: '2️⃣' },
      { w: 'three', zh: '三', e: '3️⃣' }, { w: 'four', zh: '四', e: '4️⃣' },
      { w: 'five', zh: '五', e: '5️⃣' }, { w: 'six', zh: '六', e: '6️⃣' },
      { w: 'seven', zh: '七', e: '7️⃣' }, { w: 'eight', zh: '八', e: '8️⃣' },
      { w: 'nine', zh: '九', e: '9️⃣' }, { w: 'ten', zh: '十', e: '🔟' }
    ]
  },
  {
    id: 'family', name: 'Family', zh: '家人', emoji: '👨‍👩‍👦', color: '#f43f5e',
    words: [
      { w: 'mom', zh: '妈妈', e: '👩' }, { w: 'dad', zh: '爸爸', e: '👨' },
      { w: 'baby', zh: '宝宝', e: '👶' }, { w: 'sister', zh: '姐妹', e: '👧' },
      { w: 'brother', zh: '兄弟', e: '👦' }, { w: 'grandma', zh: '奶奶', e: '👵' },
      { w: 'grandpa', zh: '爷爷', e: '👴' }, { w: 'family', zh: '家庭', e: '👨‍👩‍👦' },
      { w: 'friend', zh: '朋友', e: '🧑‍🤝‍🧑' }
    ]
  },
  {
    id: 'body', name: 'My Body', zh: '身体', emoji: '🧒', color: '#14b8a6',
    words: [
      { w: 'eye', zh: '眼睛', e: '👁️' }, { w: 'ear', zh: '耳朵', e: '👂' },
      { w: 'nose', zh: '鼻子', e: '👃' }, { w: 'mouth', zh: '嘴巴', e: '👄' },
      { w: 'hand', zh: '手', e: '✋' }, { w: 'foot', zh: '脚', e: '🦶' },
      { w: 'hair', zh: '头发', e: '💇' }, { w: 'tooth', zh: '牙齿', e: '🦷' },
      { w: 'leg', zh: '腿', e: '🦵' }, { w: 'arm', zh: '手臂', e: '💪' },
      { w: 'tongue', zh: '舌头', e: '👅' }, { w: 'brain', zh: '大脑', e: '🧠' }
    ]
  },
  {
    id: 'clothes', name: 'Clothes', zh: '衣服', emoji: '👕', color: '#eab308',
    words: [
      { w: 'shirt', zh: '衬衫', e: '👕' }, { w: 'pants', zh: '裤子', e: '👖' },
      { w: 'shoes', zh: '鞋子', e: '👟' }, { w: 'hat', zh: '帽子', e: '🧢' },
      { w: 'socks', zh: '袜子', e: '🧦' }, { w: 'dress', zh: '连衣裙', e: '👗' },
      { w: 'coat', zh: '外套', e: '🧥' }, { w: 'gloves', zh: '手套', e: '🧤' },
      { w: 'scarf', zh: '围巾', e: '🧣' }, { w: 'glasses', zh: '眼镜', e: '👓' }
    ]
  },
  {
    id: 'school', name: 'School', zh: '学校', emoji: '🎒', color: '#3b82f6',
    words: [
      { w: 'book', zh: '书', e: '📕' }, { w: 'pen', zh: '钢笔', e: '🖊️' },
      { w: 'pencil', zh: '铅笔', e: '✏️' }, { w: 'bag', zh: '书包', e: '🎒' },
      { w: 'desk', zh: '课桌', e: '🪑' }, { w: 'ruler', zh: '尺子', e: '📏' },
      { w: 'scissors', zh: '剪刀', e: '✂️' }, { w: 'crayon', zh: '蜡笔', e: '🖍️' },
      { w: 'paper', zh: '纸', e: '📄' }, { w: 'teacher', zh: '老师', e: '🧑‍🏫' },
      { w: 'school', zh: '学校', e: '🏫' }, { w: 'paint', zh: '颜料', e: '🎨' }
    ]
  },
  {
    id: 'weather', name: 'Weather', zh: '天气', emoji: '☀️', color: '#06b6d4',
    words: [
      { w: 'sun', zh: '太阳', e: '☀️' }, { w: 'rain', zh: '雨', e: '🌧️' },
      { w: 'cloud', zh: '云', e: '☁️' }, { w: 'snow', zh: '雪', e: '❄️' },
      { w: 'wind', zh: '风', e: '🌬️' }, { w: 'rainbow', zh: '彩虹', e: '🌈' },
      { w: 'storm', zh: '暴风雨', e: '⛈️' }, { w: 'hot', zh: '热', e: '🥵' },
      { w: 'cold', zh: '冷', e: '🥶' }, { w: 'umbrella', zh: '雨伞', e: '☂️' }
    ]
  },
  {
    id: 'actions', name: 'Actions', zh: '动作', emoji: '🏃', color: '#22c55e',
    words: [
      { w: 'run', zh: '跑', e: '🏃' }, { w: 'jump', zh: '跳', e: '🤸' },
      { w: 'walk', zh: '走', e: '🚶' }, { w: 'swim', zh: '游泳', e: '🏊' },
      { w: 'sing', zh: '唱歌', e: '🎤' }, { w: 'dance', zh: '跳舞', e: '💃' },
      { w: 'eat', zh: '吃', e: '😋' }, { w: 'drink', zh: '喝', e: '🧋' },
      { w: 'sleep', zh: '睡觉', e: '😴' }, { w: 'read', zh: '读', e: '📖' },
      { w: 'write', zh: '写', e: '✍️' }, { w: 'play', zh: '玩', e: '⚽' },
      { w: 'fly', zh: '飞', e: '🕊️' }, { w: 'laugh', zh: '笑', e: '😂' },
      { w: 'cry', zh: '哭', e: '😢' }, { w: 'climb', zh: '爬', e: '🧗' }
    ]
  },
  {
    id: 'vehicles', name: 'On the Go', zh: '交通工具', emoji: '🚗', color: '#ef4444',
    words: [
      { w: 'car', zh: '汽车', e: '🚗' }, { w: 'bus', zh: '公交车', e: '🚌' },
      { w: 'bike', zh: '自行车', e: '🚲' }, { w: 'train', zh: '火车', e: '🚂' },
      { w: 'plane', zh: '飞机', e: '✈️' }, { w: 'boat', zh: '小船', e: '⛵' },
      { w: 'truck', zh: '卡车', e: '🚚' }, { w: 'taxi', zh: '出租车', e: '🚕' },
      { w: 'rocket', zh: '火箭', e: '🚀' }, { w: 'ship', zh: '轮船', e: '🚢' }
    ]
  },
  {
    id: 'home', name: 'My Home', zh: '家', emoji: '🏠', color: '#a855f7',
    words: [
      { w: 'house', zh: '房子', e: '🏠' }, { w: 'door', zh: '门', e: '🚪' },
      { w: 'window', zh: '窗户', e: '🪟' }, { w: 'bed', zh: '床', e: '🛏️' },
      { w: 'sofa', zh: '沙发', e: '🛋️' }, { w: 'lamp', zh: '台灯', e: '💡' },
      { w: 'clock', zh: '钟', e: '🕐' }, { w: 'cup', zh: '杯子', e: '🥤' },
      { w: 'spoon', zh: '勺子', e: '🥄' }, { w: 'fork', zh: '叉子', e: '🍴' },
      { w: 'plate', zh: '盘子', e: '🍽️' }, { w: 'key', zh: '钥匙', e: '🔑' },
      { w: 'bath', zh: '洗澡', e: '🛁' }, { w: 'mirror', zh: '镜子', e: '🪞' }
    ]
  },
  {
    id: 'toys', name: 'Toys', zh: '玩具', emoji: '🧸', color: '#ec4899',
    words: [
      { w: 'ball', zh: '球', e: '🏀' }, { w: 'doll', zh: '娃娃', e: '🪆' },
      { w: 'teddy', zh: '泰迪熊', e: '🧸' }, { w: 'kite', zh: '风筝', e: '🪁' },
      { w: 'blocks', zh: '积木', e: '🧱' }, { w: 'puzzle', zh: '拼图', e: '🧩' },
      { w: 'robot', zh: '机器人', e: '🤖' }, { w: 'balloon', zh: '气球', e: '🎈' },
      { w: 'drum', zh: '鼓', e: '🥁' }, { w: 'game', zh: '游戏', e: '🎮' }
    ]
  },
  {
    id: 'nature', name: 'Nature', zh: '大自然', emoji: '🌳', color: '#16a34a',
    words: [
      { w: 'tree', zh: '树', e: '🌳' }, { w: 'flower', zh: '花', e: '🌷' },
      { w: 'leaf', zh: '叶子', e: '🍃' }, { w: 'grass', zh: '草', e: '🌿' },
      { w: 'mountain', zh: '山', e: '⛰️' }, { w: 'river', zh: '河', e: '🏞️' },
      { w: 'sea', zh: '大海', e: '🌊' }, { w: 'star', zh: '星星', e: '⭐' },
      { w: 'moon', zh: '月亮', e: '🌙' }, { w: 'fire', zh: '火', e: '🔥' },
      { w: 'stone', zh: '石头', e: '🪨' }, { w: 'sand', zh: '沙子', e: '🏖️' }
    ]
  }
];

/* Every word in one flat list, tagged with its topic. */
const ALL_WORDS = TOPICS.flatMap(t =>
  t.words.map(w => Object.assign({ topic: t.id, color: t.color }, w))
);

const WORD_BY_KEY = {};
ALL_WORDS.forEach(w => { WORD_BY_KEY[w.w] = w; });

/* ---- Letter Land: phonics sound + a friendly example ---- */
const LETTERS = [
  { L: 'A', sound: 'aa', word: 'apple', zh: '苹果', e: '🍎' },
  { L: 'B', sound: 'buh', word: 'ball', zh: '球', e: '⚽' },
  { L: 'C', sound: 'kuh', word: 'cat', zh: '猫', e: '🐱' },
  { L: 'D', sound: 'duh', word: 'dog', zh: '狗', e: '🐶' },
  { L: 'E', sound: 'eh', word: 'egg', zh: '鸡蛋', e: '🥚' },
  { L: 'F', sound: 'fff', word: 'fish', zh: '鱼', e: '🐟' },
  { L: 'G', sound: 'guh', word: 'goat', zh: '山羊', e: '🐐' },
  { L: 'H', sound: 'huh', word: 'hat', zh: '帽子', e: '🧢' },
  { L: 'I', sound: 'ih', word: 'ice cream', zh: '冰淇淋', e: '🍦' },
  { L: 'J', sound: 'juh', word: 'jump', zh: '跳', e: '🤸' },
  { L: 'K', sound: 'kuh', word: 'key', zh: '钥匙', e: '🔑' },
  { L: 'L', sound: 'lll', word: 'lion', zh: '狮子', e: '🦁' },
  { L: 'M', sound: 'mmm', word: 'moon', zh: '月亮', e: '🌙' },
  { L: 'N', sound: 'nnn', word: 'nose', zh: '鼻子', e: '👃' },
  { L: 'O', sound: 'ah', word: 'orange', zh: '橙子', e: '🍊' },
  { L: 'P', sound: 'puh', word: 'pig', zh: '猪', e: '🐷' },
  { L: 'Q', sound: 'kwuh', word: 'queen', zh: '女王', e: '👑' },
  { L: 'R', sound: 'rrr', word: 'rain', zh: '雨', e: '🌧️' },
  { L: 'S', sound: 'sss', word: 'sun', zh: '太阳', e: '☀️' },
  { L: 'T', sound: 'tuh', word: 'tree', zh: '树', e: '🌳' },
  { L: 'U', sound: 'uh', word: 'umbrella', zh: '雨伞', e: '☂️' },
  { L: 'V', sound: 'vvv', word: 'van', zh: '面包车', e: '🚐' },
  { L: 'W', sound: 'wuh', word: 'water', zh: '水', e: '💧' },
  { L: 'X', sound: 'ks', word: 'box', zh: '盒子', e: '📦' },
  { L: 'Y', sound: 'yuh', word: 'yellow', zh: '黄色', e: '🟨' },
  { L: 'Z', sound: 'zzz', word: 'zebra', zh: '斑马', e: '🦓' }
];

/* ---- Sentence Train: build a sentence from shuffled word blocks ---- */
const SENTENCES = [
  { s: 'I like apples', zh: '我喜欢苹果', e: '🍎' },
  { s: 'The cat is sleeping', zh: '猫在睡觉', e: '😴' },
  { s: 'I can jump high', zh: '我能跳得很高', e: '🤸' },
  { s: 'My dog is happy', zh: '我的狗很开心', e: '🐶' },
  { s: 'The sun is hot', zh: '太阳很热', e: '☀️' },
  { s: 'I love my mom', zh: '我爱妈妈', e: '👩' },
  { s: 'We go to school', zh: '我们去学校', e: '🏫' },
  { s: 'The bird can fly', zh: '鸟会飞', e: '🐦' },
  { s: 'I want some water', zh: '我想要一些水', e: '💧' },
  { s: 'This is my book', zh: '这是我的书', e: '📕' },
  { s: 'The fish swims fast', zh: '鱼游得很快', e: '🐟' },
  { s: 'I am six years old', zh: '我六岁了', e: '6️⃣' },
  { s: 'Let us play a game', zh: '我们来玩游戏吧', e: '🎮' },
  { s: 'The moon is very big', zh: '月亮很大', e: '🌙' },
  { s: 'I brush my teeth', zh: '我刷牙', e: '🦷' },
  { s: 'Dad drives the car', zh: '爸爸开车', e: '🚗' },
  { s: 'The bear eats honey', zh: '熊吃蜂蜜', e: '🐻' },
  { s: 'I see a rainbow', zh: '我看见彩虹', e: '🌈' }
];

/* ---- Story Time: tap a line to hear it ---- */
const STORIES = [
  {
    id: 'lost-kite', title: 'The Lost Kite', zh: '丢失的风筝', cover: '🪁',
    color: '#0ea5e9',
    pages: [
      { e: '🪁', s: 'Neo has a big red kite.', zh: 'Neo 有一只大红风筝。' },
      { e: '🌬️', s: 'The wind is strong today.', zh: '今天风很大。' },
      { e: '😲', s: 'Oh no! The kite flies away!', zh: '哦不！风筝飞走了！' },
      { e: '🏃', s: 'Neo runs after the kite.', zh: 'Neo 追着风筝跑。' },
      { e: '🌳', s: 'The kite is in a tall tree.', zh: '风筝挂在一棵高高的树上。' },
      { e: '🐦', s: 'A little bird helps him.', zh: '一只小鸟帮助了他。' },
      { e: '🎉', s: 'Thank you, bird! Neo is happy.', zh: '谢谢你，小鸟！Neo 很开心。' }
    ]
  },
  {
    id: 'hungry-panda', title: 'The Hungry Panda', zh: '饿肚子的熊猫', cover: '🐼',
    color: '#22c55e',
    pages: [
      { e: '🐼', s: 'This is Pip the panda.', zh: '这是熊猫皮普。' },
      { e: '🍽️', s: 'Pip is very hungry.', zh: '皮普非常饿。' },
      { e: '🎋', s: 'He looks for bamboo.', zh: '他去找竹子。' },
      { e: '🌧️', s: 'But it starts to rain.', zh: '可是下起雨来了。' },
      { e: '☂️', s: 'A friend brings an umbrella.', zh: '一个朋友带来了雨伞。' },
      { e: '🍚', s: 'They share a warm lunch.', zh: '他们一起吃了温暖的午饭。' },
      { e: '😊', s: 'Sharing makes food taste better.', zh: '分享让食物更美味。' }
    ]
  },
  {
    id: 'moon-boat', title: 'The Moon Boat', zh: '月亮小船', cover: '🌙',
    color: '#8b5cf6',
    pages: [
      { e: '🛏️', s: 'It is time for bed.', zh: '该睡觉了。' },
      { e: '🌙', s: 'Neo sees a moon boat.', zh: 'Neo 看见一只月亮小船。' },
      { e: '⛵', s: 'He climbs in and sails up.', zh: '他爬上去，向天上驶去。' },
      { e: '⭐', s: 'The stars say hello.', zh: '星星们向他问好。' },
      { e: '🐳', s: 'A sky whale swims by.', zh: '一只天空鲸鱼游过。' },
      { e: '🎵', s: 'The moon sings a soft song.', zh: '月亮唱起轻柔的歌。' },
      { e: '😴', s: 'Good night, Neo. Sweet dreams.', zh: '晚安，Neo。做个好梦。' }
    ]
  },
  {
    id: 'brave-turtle', title: 'The Brave Turtle', zh: '勇敢的小乌龟', cover: '🐢',
    color: '#f59e0b',
    pages: [
      { e: '🐢', s: 'Tilly the turtle is slow.', zh: '小乌龟蒂莉走得很慢。' },
      { e: '🐇', s: 'The rabbit laughs at her.', zh: '兔子嘲笑她。' },
      { e: '⛰️', s: 'They climb a big hill.', zh: '他们要爬上一座大山。' },
      { e: '😪', s: 'The rabbit takes a nap.', zh: '兔子睡了一觉。' },
      { e: '🐢', s: 'Tilly keeps going, step by step.', zh: '蒂莉一步一步地往前走。' },
      { e: '🏁', s: 'She gets to the top first!', zh: '她第一个到达山顶！' },
      { e: '💪', s: 'Slow and steady wins the race.', zh: '慢而稳，才能赢。' }
    ]
  }
];

/* ---- Rhyme Time: original chants, written for this app ---- */
const RHYMES = [
  {
    id: 'hello-sun', title: 'Hello, Sun!', zh: '你好，太阳！', e: '☀️', color: '#f59e0b',
    lines: [
      'Hello, sun, up in the sky,',
      'Wave your light and say goodbye.',
      'Hello, cloud, so soft and slow,',
      'Where, oh where, do you want to go?'
    ]
  },
  {
    id: 'count-my-toes', title: 'Count My Toes', zh: '数数脚趾', e: '🦶', color: '#ec4899',
    lines: [
      'One, two, I count my toes,',
      'Three, four, I touch my nose.',
      'Five, six, I clap my hands,',
      'Seven, eight, I jump and land!'
    ]
  },
  {
    id: 'rainy-day', title: 'Rainy Day', zh: '下雨天', e: '🌧️', color: '#0ea5e9',
    lines: [
      'Rain, rain, on my window,',
      'Drip and drop and down you go.',
      'Boots are on, umbrella too,',
      'Splash! A puddle just for you!'
    ]
  },
  {
    id: 'good-night', title: 'Good Night', zh: '晚安', e: '🌙', color: '#8b5cf6',
    lines: [
      'Good night, moon, good night, star,',
      'Good night, cars both near and far.',
      'Close my eyes and hug my bear,',
      'Dreams are waiting everywhere.'
    ]
  }
];
