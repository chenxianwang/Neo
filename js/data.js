/* Neo — all the learning content lives here.
   Add words freely: {w: english, zh: chinese, e: emoji}.
   Everything else in the app reads from these tables.

   Two rules the file has to keep, both enforced by test/data-test.js:

   - **No word twice.** ALL_WORDS is flat and WORD_BY_KEY takes the last one,
     so a repeat shows up twice in Word World and once in the report.
   - **No emoji twice.** Listen & Pick and Memory Match ask the child to tell
     words apart by their picture, so picturePool drops any word whose emoji is
     already spoken for. A duplicate does not break anything visibly — the word
     just never appears in those two games, with nothing to say why.

   The second rule is what makes a new word take a minute rather than a second.
   It is worth it: the alternative is a round a child cannot win, where he taps
   a picture that is genuinely right and is told he is wrong. */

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
      { w: 'bee', zh: '蜜蜂', e: '🐝' }, { w: 'turtle', zh: '乌龟', e: '🐢' },
      { w: 'sheep', zh: '绵羊', e: '🐑' }, { w: 'goat', zh: '山羊', e: '🐐' },
      { w: 'chicken', zh: '小鸡', e: '🐔' }, { w: 'mouse', zh: '老鼠', e: '🐭' },
      { w: 'fox', zh: '狐狸', e: '🦊' }, { w: 'snake', zh: '蛇', e: '🐍' },
      { w: 'owl', zh: '猫头鹰', e: '🦉' }, { w: 'giraffe', zh: '长颈鹿', e: '🦒' },
      { w: 'zebra', zh: '斑马', e: '🦓' }, { w: 'koala', zh: '考拉', e: '🐨' },
      { w: 'deer', zh: '小鹿', e: '🦌' }, { w: 'squirrel', zh: '松鼠', e: '🐿️' }
    ]
  },
  {
    id: 'bugs', name: 'Little Bugs', zh: '小昆虫', emoji: '🐛', color: '#84cc16',
    words: [
      { w: 'ant', zh: '蚂蚁', e: '🐜' }, { w: 'spider', zh: '蜘蛛', e: '🕷️' },
      { w: 'butterfly', zh: '蝴蝶', e: '🦋' }, { w: 'ladybug', zh: '瓢虫', e: '🐞' },
      { w: 'snail', zh: '蜗牛', e: '🐌' }, { w: 'worm', zh: '虫子', e: '🪱' },
      { w: 'caterpillar', zh: '毛毛虫', e: '🐛' }, { w: 'cricket', zh: '蟋蟀', e: '🦗' },
      { w: 'mosquito', zh: '蚊子', e: '🦟' }, { w: 'web', zh: '蜘蛛网', e: '🕸️' }
    ]
  },
  {
    id: 'sea', name: 'In the Sea', zh: '海洋动物', emoji: '🐬', color: '#0891b2',
    words: [
      { w: 'whale', zh: '鲸鱼', e: '🐋' }, { w: 'dolphin', zh: '海豚', e: '🐬' },
      { w: 'shark', zh: '鲨鱼', e: '🦈' }, { w: 'octopus', zh: '章鱼', e: '🐙' },
      { w: 'crab', zh: '螃蟹', e: '🦀' }, { w: 'seal', zh: '海豹', e: '🦭' },
      { w: 'penguin', zh: '企鹅', e: '🐧' }, { w: 'lobster', zh: '龙虾', e: '🦞' },
      { w: 'shrimp', zh: '小虾', e: '🦐' }, { w: 'squid', zh: '鱿鱼', e: '🦑' }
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
      { w: 'cheese', zh: '奶酪', e: '🧀' }, { w: 'corn', zh: '玉米', e: '🌽' },
      { w: 'pear', zh: '梨', e: '🍐' }, { w: 'peach', zh: '桃子', e: '🍑' },
      { w: 'lemon', zh: '柠檬', e: '🍋' }, { w: 'cherry', zh: '樱桃', e: '🍒' },
      { w: 'mango', zh: '芒果', e: '🥭' }, { w: 'pineapple', zh: '菠萝', e: '🍍' },
      { w: 'potato', zh: '土豆', e: '🥔' }, { w: 'mushroom', zh: '蘑菇', e: '🍄' },
      { w: 'soup', zh: '汤', e: '🍲' }, { w: 'pizza', zh: '披萨', e: '🍕' },
      { w: 'candy', zh: '糖果', e: '🍬' }, { w: 'honey', zh: '蜂蜜', e: '🍯' },
      { w: 'water', zh: '水', e: '💧' }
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
      { w: 'nine', zh: '九', e: '9️⃣' }, { w: 'ten', zh: '十', e: '🔟' },
      { w: 'zero', zh: '零', e: '0️⃣' }, { w: 'hundred', zh: '一百', e: '💯' },
      { w: 'first', zh: '第一', e: '🥇' }, { w: 'second', zh: '第二', e: '🥈' },
      { w: 'third', zh: '第三', e: '🥉' }
    ]
  },
  {
    id: 'family', name: 'Family', zh: '家人', emoji: '👨‍👩‍👦', color: '#f43f5e',
    words: [
      { w: 'mom', zh: '妈妈', e: '👩' }, { w: 'dad', zh: '爸爸', e: '👨' },
      { w: 'baby', zh: '宝宝', e: '👶' }, { w: 'sister', zh: '姐妹', e: '👧' },
      { w: 'brother', zh: '兄弟', e: '👦' }, { w: 'grandma', zh: '奶奶', e: '👵' },
      { w: 'grandpa', zh: '爷爷', e: '👴' }, { w: 'family', zh: '家庭', e: '👨‍👩‍👦' },
      { w: 'friend', zh: '朋友', e: '🧑‍🤝‍🧑' }, { w: 'uncle', zh: '叔叔', e: '🧔' },
      { w: 'aunt', zh: '阿姨', e: '👩‍🦰' }, { w: 'me', zh: '我', e: '🙋' },
      { w: 'pet', zh: '宠物', e: '🐾' }
    ]
  },
  {
    id: 'feelings', name: 'How I Feel', zh: '心情', emoji: '😊', color: '#f97316',
    words: [
      { w: 'happy', zh: '开心', e: '😊' }, { w: 'sad', zh: '难过', e: '🙁' },
      { w: 'angry', zh: '生气', e: '😠' }, { w: 'tired', zh: '累', e: '🥱' },
      { w: 'scared', zh: '害怕', e: '😨' }, { w: 'shy', zh: '害羞', e: '😳' },
      { w: 'surprised', zh: '惊讶', e: '😮' }, { w: 'excited', zh: '兴奋', e: '🤩' },
      { w: 'love', zh: '爱', e: '🥰' }, { w: 'brave', zh: '勇敢', e: '🦸' },
      { w: 'sorry', zh: '对不起', e: '🙇' }, { w: 'silly', zh: '傻乎乎', e: '🤪' }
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
      { w: 'tongue', zh: '舌头', e: '👅' }, { w: 'brain', zh: '大脑', e: '🧠' },
      { w: 'finger', zh: '手指', e: '👆' }, { w: 'thumb', zh: '大拇指', e: '👍' },
      { w: 'heart', zh: '心', e: '❤️' }, { w: 'bone', zh: '骨头', e: '🦴' },
      { w: 'face', zh: '脸', e: '😐' }
    ]
  },
  {
    id: 'clothes', name: 'Clothes', zh: '衣服', emoji: '👕', color: '#eab308',
    words: [
      { w: 'shirt', zh: '衬衫', e: '👕' }, { w: 'pants', zh: '裤子', e: '👖' },
      { w: 'shoes', zh: '鞋子', e: '👟' }, { w: 'hat', zh: '帽子', e: '🧢' },
      { w: 'socks', zh: '袜子', e: '🧦' }, { w: 'dress', zh: '连衣裙', e: '👗' },
      { w: 'coat', zh: '外套', e: '🧥' }, { w: 'gloves', zh: '手套', e: '🧤' },
      { w: 'scarf', zh: '围巾', e: '🧣' }, { w: 'glasses', zh: '眼镜', e: '👓' },
      { w: 'boots', zh: '靴子', e: '🥾' }, { w: 'shorts', zh: '短裤', e: '🩳' },
      { w: 'swimsuit', zh: '泳衣', e: '🩱' }, { w: 'tie', zh: '领带', e: '👔' },
      { w: 'ring', zh: '戒指', e: '💍' }, { w: 'watch', zh: '手表', e: '⌚' }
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
      { w: 'school', zh: '学校', e: '🏫' }, { w: 'paint', zh: '颜料', e: '🎨' },
      { w: 'notebook', zh: '本子', e: '📓' }, { w: 'student', zh: '学生', e: '🧑‍🎓' },
      { w: 'computer', zh: '电脑', e: '💻' }, { w: 'bell', zh: '铃', e: '🔔' },
      { w: 'map', zh: '地图', e: '🗺️' }, { w: 'globe', zh: '地球仪', e: '🌍' }
    ]
  },
  {
    id: 'weather', name: 'Weather', zh: '天气', emoji: '☀️', color: '#06b6d4',
    words: [
      { w: 'sun', zh: '太阳', e: '☀️' }, { w: 'rain', zh: '雨', e: '🌧️' },
      { w: 'cloud', zh: '云', e: '☁️' }, { w: 'snow', zh: '雪', e: '❄️' },
      { w: 'wind', zh: '风', e: '🌬️' }, { w: 'rainbow', zh: '彩虹', e: '🌈' },
      { w: 'storm', zh: '暴风雨', e: '⛈️' }, { w: 'hot', zh: '热', e: '🥵' },
      { w: 'cold', zh: '冷', e: '🥶' }, { w: 'umbrella', zh: '雨伞', e: '☂️' },
      { w: 'fog', zh: '雾', e: '🌫️' }, { w: 'ice', zh: '冰', e: '🧊' },
      { w: 'thunder', zh: '雷', e: '⚡' }, { w: 'sky', zh: '天空', e: '🌌' },
      { w: 'night', zh: '夜晚', e: '🌃' }, { w: 'warm', zh: '温暖', e: '🌡️' }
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
      { w: 'cry', zh: '哭', e: '😢' }, { w: 'climb', zh: '爬', e: '🧗' },
      { w: 'stand', zh: '站', e: '🧍' }, { w: 'cook', zh: '做饭', e: '🍳' },
      { w: 'wash', zh: '洗', e: '🧼' }, { w: 'brush', zh: '刷牙', e: '🪥' },
      { w: 'help', zh: '帮忙', e: '🤝' }, { w: 'look', zh: '看', e: '👀' },
      { w: 'talk', zh: '说话', e: '🗣️' }, { w: 'hug', zh: '拥抱', e: '🤗' },
      { w: 'ride', zh: '骑', e: '🚴' }, { w: 'stop', zh: '停', e: '🛑' }
    ]
  },
  {
    id: 'vehicles', name: 'On the Go', zh: '交通工具', emoji: '🚗', color: '#ef4444',
    words: [
      { w: 'car', zh: '汽车', e: '🚗' }, { w: 'bus', zh: '公交车', e: '🚌' },
      { w: 'bike', zh: '自行车', e: '🚲' }, { w: 'train', zh: '火车', e: '🚂' },
      { w: 'plane', zh: '飞机', e: '✈️' }, { w: 'boat', zh: '小船', e: '⛵' },
      { w: 'truck', zh: '卡车', e: '🚚' }, { w: 'taxi', zh: '出租车', e: '🚕' },
      { w: 'rocket', zh: '火箭', e: '🚀' }, { w: 'ship', zh: '轮船', e: '🚢' },
      { w: 'motorbike', zh: '摩托车', e: '🏍️' }, { w: 'tractor', zh: '拖拉机', e: '🚜' },
      { w: 'fire truck', zh: '消防车', e: '🚒' }, { w: 'ambulance', zh: '救护车', e: '🚑' },
      { w: 'helicopter', zh: '直升机', e: '🚁' }, { w: 'scooter', zh: '滑板车', e: '🛴' }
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
      { w: 'bath', zh: '洗澡', e: '🛁' }, { w: 'mirror', zh: '镜子', e: '🪞' },
      { w: 'chair', zh: '椅子', e: '💺' }, { w: 'toilet', zh: '马桶', e: '🚽' },
      { w: 'towel', zh: '毛巾', e: '🧻' }, { w: 'phone', zh: '手机', e: '📱' },
      { w: 'stairs', zh: '楼梯', e: '🪜' }, { w: 'garden', zh: '花园', e: '🌱' }
    ]
  },
  {
    id: 'places', name: 'Around Town', zh: '城市', emoji: '🏙️', color: '#0284c7',
    words: [
      { w: 'park', zh: '公园', e: '⛲' }, { w: 'shop', zh: '商店', e: '🏪' },
      { w: 'hospital', zh: '医院', e: '🏥' }, { w: 'library', zh: '图书馆', e: '📚' },
      { w: 'bank', zh: '银行', e: '🏦' }, { w: 'market', zh: '市场', e: '🛒' },
      { w: 'street', zh: '街道', e: '🛣️' }, { w: 'bridge', zh: '桥', e: '🌉' },
      { w: 'farm', zh: '农场', e: '🏡' }, { w: 'city', zh: '城市', e: '🏙️' }
    ]
  },
  {
    id: 'jobs', name: 'When I Grow Up', zh: '长大以后', emoji: '👩‍🚒', color: '#7c3aed',
    words: [
      { w: 'doctor', zh: '医生', e: '🧑‍⚕️' }, { w: 'police', zh: '警察', e: '👮' },
      { w: 'chef', zh: '厨师', e: '🧑‍🍳' }, { w: 'farmer', zh: '农民', e: '🧑‍🌾' },
      { w: 'pilot', zh: '飞行员', e: '🧑‍✈️' }, { w: 'firefighter', zh: '消防员', e: '🧑‍🚒' },
      { w: 'singer', zh: '歌手', e: '🧑‍🎤' }, { w: 'artist', zh: '画家', e: '🧑‍🎨' },
      { w: 'scientist', zh: '科学家', e: '🧑‍🔬' }, { w: 'astronaut', zh: '宇航员', e: '🧑‍🚀' }
    ]
  },
  {
    id: 'toys', name: 'Toys', zh: '玩具', emoji: '🧸', color: '#ec4899',
    words: [
      { w: 'ball', zh: '球', e: '🏀' }, { w: 'doll', zh: '娃娃', e: '🪆' },
      { w: 'teddy', zh: '泰迪熊', e: '🧸' }, { w: 'kite', zh: '风筝', e: '🪁' },
      { w: 'blocks', zh: '积木', e: '🧱' }, { w: 'puzzle', zh: '拼图', e: '🧩' },
      { w: 'robot', zh: '机器人', e: '🤖' }, { w: 'balloon', zh: '气球', e: '🎈' },
      { w: 'drum', zh: '鼓', e: '🥁' }, { w: 'game', zh: '游戏', e: '🎮' },
      { w: 'yo-yo', zh: '悠悠球', e: '🪀' }, { w: 'dice', zh: '骰子', e: '🎲' },
      { w: 'card', zh: '卡片', e: '🃏' }, { w: 'crown', zh: '王冠', e: '👑' }
    ]
  },
  {
    id: 'music', name: 'Music Time', zh: '音乐', emoji: '🎵', color: '#db2777',
    words: [
      { w: 'piano', zh: '钢琴', e: '🎹' }, { w: 'guitar', zh: '吉他', e: '🎸' },
      { w: 'violin', zh: '小提琴', e: '🎻' }, { w: 'trumpet', zh: '小号', e: '🎺' },
      { w: 'song', zh: '歌', e: '🎵' }, { w: 'music', zh: '音乐', e: '🎶' },
      { w: 'headphones', zh: '耳机', e: '🎧' }, { w: 'radio', zh: '收音机', e: '📻' }
    ]
  },
  {
    id: 'sports', name: "Let's Play", zh: '运动', emoji: '🏅', color: '#16a34a',
    words: [
      { w: 'tennis', zh: '网球', e: '🎾' }, { w: 'badminton', zh: '羽毛球', e: '🏸' },
      { w: 'baseball', zh: '棒球', e: '⚾' }, { w: 'ping-pong', zh: '乒乓球', e: '🏓' },
      { w: 'skating', zh: '滑冰', e: '⛸️' }, { w: 'skiing', zh: '滑雪', e: '🎿' },
      { w: 'bowling', zh: '保龄球', e: '🎳' }, { w: 'medal', zh: '奖牌', e: '🏅' },
      { w: 'race', zh: '比赛', e: '🏁' }
    ]
  },
  {
    id: 'party', name: 'Party Day', zh: '生日会', emoji: '🎂', color: '#f43f5e',
    words: [
      { w: 'birthday', zh: '生日', e: '🎂' }, { w: 'present', zh: '礼物', e: '🎁' },
      { w: 'party', zh: '派对', e: '🎉' }, { w: 'candle', zh: '蜡烛', e: '🕯️' },
      { w: 'confetti', zh: '彩纸', e: '🎊' }, { w: 'ribbon', zh: '丝带', e: '🎀' },
      { w: 'magic', zh: '魔法', e: '✨' }, { w: 'clown', zh: '小丑', e: '🤡' }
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
      { w: 'stone', zh: '石头', e: '🪨' }, { w: 'sand', zh: '沙子', e: '🏖️' },
      { w: 'forest', zh: '森林', e: '🌲' }, { w: 'island', zh: '小岛', e: '🏝️' },
      { w: 'shell', zh: '贝壳', e: '🐚' }, { w: 'feather', zh: '羽毛', e: '🪶' },
      { w: 'wood', zh: '木头', e: '🪵' }, { w: 'sunflower', zh: '向日葵', e: '🌻' }
    ]
  },
  {
    id: 'space', name: 'Up in Space', zh: '太空', emoji: '🪐', color: '#6366f1',
    words: [
      { w: 'planet', zh: '行星', e: '🪐' }, { w: 'earth', zh: '地球', e: '🌏' },
      { w: 'alien', zh: '外星人', e: '👽' }, { w: 'satellite', zh: '卫星', e: '🛰️' },
      { w: 'telescope', zh: '望远镜', e: '🔭' }, { w: 'comet', zh: '彗星', e: '☄️' },
      { w: 'spaceship', zh: '宇宙飞船', e: '🛸' }
    ]
  }
];

/* Every word in one flat list, tagged with its topic. */
const ALL_WORDS = TOPICS.flatMap(t =>
  t.words.map(w => Object.assign({ topic: t.id, color: t.color }, w))
);

const WORD_BY_KEY = {};
ALL_WORDS.forEach(w => { WORD_BY_KEY[w.w] = w; });

/* ---- Letter Land: phonics sound + a friendly example ----

   `word` is the one on the big card; `more` are two others starting with the
   same letter, shown as tappable chips underneath. Three examples is what makes
   a letter a *sound* rather than a picture of one word: a child who only ever
   hears "B is for ball" learns the ball, not the b. */
const LETTERS = [
  { L: 'A', sound: 'aa', word: 'apple', zh: '苹果', e: '🍎',
    more: [{ word: 'ant', zh: '蚂蚁', e: '🐜' }, { word: 'arm', zh: '手臂', e: '💪' }] },
  { L: 'B', sound: 'buh', word: 'ball', zh: '球', e: '⚽',
    more: [{ word: 'bird', zh: '鸟', e: '🐦' }, { word: 'bus', zh: '公交车', e: '🚌' }] },
  { L: 'C', sound: 'kuh', word: 'cat', zh: '猫', e: '🐱',
    more: [{ word: 'cake', zh: '蛋糕', e: '🍰' }, { word: 'car', zh: '汽车', e: '🚗' }] },
  { L: 'D', sound: 'duh', word: 'dog', zh: '狗', e: '🐶',
    more: [{ word: 'duck', zh: '鸭子', e: '🦆' }, { word: 'door', zh: '门', e: '🚪' }] },
  { L: 'E', sound: 'eh', word: 'egg', zh: '鸡蛋', e: '🥚',
    more: [{ word: 'elephant', zh: '大象', e: '🐘' }, { word: 'ear', zh: '耳朵', e: '👂' }] },
  { L: 'F', sound: 'fff', word: 'fish', zh: '鱼', e: '🐟',
    more: [{ word: 'frog', zh: '青蛙', e: '🐸' }, { word: 'flower', zh: '花', e: '🌷' }] },
  { L: 'G', sound: 'guh', word: 'goat', zh: '山羊', e: '🐐',
    more: [{ word: 'grapes', zh: '葡萄', e: '🍇' }, { word: 'gift', zh: '礼物', e: '🎁' }] },
  { L: 'H', sound: 'huh', word: 'hat', zh: '帽子', e: '🧢',
    more: [{ word: 'house', zh: '房子', e: '🏠' }, { word: 'hand', zh: '手', e: '✋' }] },
  { L: 'I', sound: 'ih', word: 'ice cream', zh: '冰淇淋', e: '🍦',
    more: [{ word: 'ice', zh: '冰', e: '🧊' }, { word: 'island', zh: '小岛', e: '🏝️' }] },
  { L: 'J', sound: 'juh', word: 'jump', zh: '跳', e: '🤸',
    more: [{ word: 'juice', zh: '果汁', e: '🧃' }, { word: 'jacket', zh: '外套', e: '🧥' }] },
  { L: 'K', sound: 'kuh', word: 'key', zh: '钥匙', e: '🔑',
    more: [{ word: 'kite', zh: '风筝', e: '🪁' }, { word: 'king', zh: '国王', e: '🤴' }] },
  { L: 'L', sound: 'lll', word: 'lion', zh: '狮子', e: '🦁',
    more: [{ word: 'leaf', zh: '叶子', e: '🍃' }, { word: 'lamp', zh: '台灯', e: '💡' }] },
  { L: 'M', sound: 'mmm', word: 'moon', zh: '月亮', e: '🌙',
    more: [{ word: 'milk', zh: '牛奶', e: '🥛' }, { word: 'monkey', zh: '猴子', e: '🐵' }] },
  { L: 'N', sound: 'nnn', word: 'nose', zh: '鼻子', e: '👃',
    more: [{ word: 'night', zh: '夜晚', e: '🌃' }, { word: 'noodles', zh: '面条', e: '🍜' }] },
  { L: 'O', sound: 'ah', word: 'orange', zh: '橙子', e: '🍊',
    more: [{ word: 'octopus', zh: '章鱼', e: '🐙' }, { word: 'owl', zh: '猫头鹰', e: '🦉' }] },
  { L: 'P', sound: 'puh', word: 'pig', zh: '猪', e: '🐷',
    more: [{ word: 'panda', zh: '熊猫', e: '🐼' }, { word: 'pencil', zh: '铅笔', e: '✏️' }] },
  { L: 'Q', sound: 'kwuh', word: 'queen', zh: '女王', e: '👑',
    more: [{ word: 'quiet', zh: '安静', e: '🤫' }, { word: 'question', zh: '问题', e: '❓' }] },
  { L: 'R', sound: 'rrr', word: 'rain', zh: '雨', e: '🌧️',
    more: [{ word: 'rabbit', zh: '兔子', e: '🐰' }, { word: 'robot', zh: '机器人', e: '🤖' }] },
  { L: 'S', sound: 'sss', word: 'sun', zh: '太阳', e: '☀️',
    more: [{ word: 'star', zh: '星星', e: '⭐' }, { word: 'snake', zh: '蛇', e: '🐍' }] },
  { L: 'T', sound: 'tuh', word: 'tree', zh: '树', e: '🌳',
    more: [{ word: 'tiger', zh: '老虎', e: '🐯' }, { word: 'train', zh: '火车', e: '🚂' }] },
  { L: 'U', sound: 'uh', word: 'umbrella', zh: '雨伞', e: '☂️',
    more: [{ word: 'up', zh: '上面', e: '⬆️' }, { word: 'uncle', zh: '叔叔', e: '🧔' }] },
  { L: 'V', sound: 'vvv', word: 'van', zh: '面包车', e: '🚐',
    more: [{ word: 'violin', zh: '小提琴', e: '🎻' }, { word: 'vegetable', zh: '蔬菜', e: '🥦' }] },
  { L: 'W', sound: 'wuh', word: 'water', zh: '水', e: '💧',
    more: [{ word: 'window', zh: '窗户', e: '🪟' }, { word: 'whale', zh: '鲸鱼', e: '🐋' }] },
  // X almost never starts a word a six-year-old knows, so its examples are the
  // ones where the sound actually lives: at the end.
  { L: 'X', sound: 'ks', word: 'box', zh: '盒子', e: '📦',
    more: [{ word: 'fox', zh: '狐狸', e: '🦊' }, { word: 'six', zh: '六', e: '6️⃣' }] },
  { L: 'Y', sound: 'yuh', word: 'yellow', zh: '黄色', e: '🟨',
    more: [{ word: 'yo-yo', zh: '悠悠球', e: '🪀' }, { word: 'yes', zh: '是', e: '👍' }] },
  { L: 'Z', sound: 'zzz', word: 'zebra', zh: '斑马', e: '🦓',
    more: [{ word: 'zero', zh: '零', e: '0️⃣' }, { word: 'zoo', zh: '动物园', e: '🦁' }] }
];

/* ---- Sentence Train: build a sentence from shuffled word blocks ----
   Three to nine words, no punctuation: each word becomes one wagon, and a comma
   would have to live on a wagon of its own. */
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
  { s: 'I see a rainbow', zh: '我看见彩虹', e: '🌈' },
  { s: 'My shoes are blue', zh: '我的鞋子是蓝色的', e: '👟' },
  { s: 'The baby is sleeping now', zh: '宝宝正在睡觉', e: '👶' },
  { s: 'I wash my hands', zh: '我洗手', e: '🧼' },
  { s: 'Grandma makes good soup', zh: '奶奶做的汤很好喝', e: '🍲' },
  { s: 'The bus is very slow', zh: '公交车很慢', e: '🚌' },
  { s: 'I can ride a bike', zh: '我会骑自行车', e: '🚲' },
  { s: 'Two birds sit in the tree', zh: '两只鸟停在树上', e: '🌳' },
  { s: 'The panda eats bamboo', zh: '熊猫吃竹子', e: '🐼' },
  { s: 'I put on my coat', zh: '我穿上外套', e: '🧥' },
  { s: 'It is raining today', zh: '今天在下雨', e: '🌧️' },
  { s: 'My teacher is very kind', zh: '我的老师很和蔼', e: '🧑‍🏫' },
  { s: 'I help my dad cook', zh: '我帮爸爸做饭', e: '🍳' },
  { s: 'The little frog jumps away', zh: '小青蛙跳走了', e: '🐸' },
  { s: 'We eat noodles for lunch', zh: '我们午饭吃面条', e: '🍜' },
  { s: 'I have a red balloon', zh: '我有一个红气球', e: '🎈' },
  { s: 'The train goes to the sea', zh: '火车开往大海', e: '🚂' },
  { s: 'My sister can sing well', zh: '我姐姐唱歌很好听', e: '🎤' },
  { s: 'Please give me one apple', zh: '请给我一个苹果', e: '🍎' },
  { s: 'The elephant is very big', zh: '大象非常大', e: '🐘' },
  { s: 'I am not scared', zh: '我不害怕', e: '🦸' },
  { s: 'We plant a small tree', zh: '我们种一棵小树', e: '🌱' },
  { s: 'The stars come out at night', zh: '星星在夜里出来', e: '⭐' },
  { s: 'I count to ten', zh: '我数到十', e: '🔟' },
  { s: 'My hands are very cold', zh: '我的手很冷', e: '🥶' },
  { s: 'The duck swims in the river', zh: '鸭子在河里游', e: '🦆' },
  { s: 'I want to be a doctor', zh: '我想当医生', e: '🧑‍⚕️' },
  { s: 'We open the big door', zh: '我们打开那扇大门', e: '🚪' },
  { s: 'The butterfly is on a flower', zh: '蝴蝶停在花上', e: '🦋' },
  { s: 'I read a book every day', zh: '我每天读一本书', e: '📖' },
  { s: 'My birthday cake is here', zh: '我的生日蛋糕来了', e: '🎂' },
  { s: 'The snow is white and soft', zh: '雪又白又软', e: '❄️' },
  { s: 'Thank you for your help', zh: '谢谢你的帮助', e: '🤝' }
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
  },
  {
    id: 'little-seed', title: 'The Little Seed', zh: '小种子', cover: '🌱',
    color: '#16a34a',
    pages: [
      { e: '🌰', s: 'Neo holds a tiny seed.', zh: 'Neo 手里有一颗小种子。' },
      { e: '🪴', s: 'He puts it in the soil.', zh: '他把它种进土里。' },
      { e: '💧', s: 'Every day he gives it water.', zh: '他每天给它浇水。' },
      { e: '😕', s: 'Nothing happens. Neo waits.', zh: '什么也没发生。Neo 等着。' },
      { e: '🌱', s: 'One morning he sees green!', zh: '有一天早上，他看见了绿色！' },
      { e: '🌻', s: 'The seed grows into a sunflower.', zh: '种子长成了一朵向日葵。' },
      { e: '☀️', s: 'Good things take time to grow.', zh: '好东西需要时间慢慢长大。' }
    ]
  },
  {
    id: 'bus-to-grandma', title: 'The Bus to Grandma', zh: '去奶奶家的公交车', cover: '🚌',
    color: '#ef4444',
    pages: [
      { e: '🚌', s: 'Neo takes the bus alone.', zh: 'Neo 第一次自己坐公交车。' },
      { e: '🎫', s: 'Mom gives him one ticket.', zh: '妈妈给了他一张车票。' },
      { e: '🪟', s: 'He sits by the window.', zh: '他坐在窗边。' },
      { e: '🌉', s: 'The bus goes over a bridge.', zh: '公交车开过一座桥。' },
      { e: '😟', s: 'Is this the right stop?', zh: '这是对的站吗？' },
      { e: '👵', s: 'Grandma waves at the door!', zh: '奶奶在门口挥手！' },
      { e: '🥰', s: 'Neo did it all by himself.', zh: 'Neo 全靠自己做到了。' }
    ]
  },
  {
    id: 'snail-race', title: 'Sam the Snail', zh: '蜗牛山姆', cover: '🐌',
    color: '#84cc16',
    pages: [
      { e: '🐌', s: 'Sam the snail is very small.', zh: '蜗牛山姆非常小。' },
      { e: '🍃', s: 'He wants to cross one leaf.', zh: '他想爬过一片叶子。' },
      { e: '🐜', s: 'An ant runs past him.', zh: '一只蚂蚁从他身边跑过。' },
      { e: '🦋', s: 'A butterfly flies past him.', zh: '一只蝴蝶从他身边飞过。' },
      { e: '😤', s: 'Sam does not stop.', zh: '山姆没有停下来。' },
      { e: '🌈', s: 'He leaves a shiny line behind.', zh: '他身后留下一条亮亮的线。' },
      { e: '✨', s: 'Only Sam makes a road of light.', zh: '只有山姆能留下一条发光的路。' }
    ]
  },
  {
    id: 'scared-star', title: 'The Star Who Was Afraid', zh: '害怕的小星星', cover: '⭐',
    color: '#6366f1',
    pages: [
      { e: '⭐', s: 'A little star hides in a cloud.', zh: '一颗小星星躲在云里。' },
      { e: '😨', s: 'The dark sky is too big.', zh: '黑黑的天空太大了。' },
      { e: '🌙', s: 'The moon says, come out.', zh: '月亮说：出来吧。' },
      { e: '🙈', s: 'I am too small, says the star.', zh: '小星星说：我太小了。' },
      { e: '🧒', s: 'Down below, Neo looks up.', zh: '在下面，Neo 抬起头。' },
      { e: '👉', s: 'Look! That one is my star!', zh: '看！那颗是我的星星！' },
      { e: '🌟', s: 'Small is bright enough for someone.', zh: '再小的光，也照亮了一个人。' }
    ]
  },
  {
    id: 'red-shoes', title: 'The Missing Shoe', zh: '不见了的鞋子', cover: '👟',
    color: '#ec4899',
    pages: [
      { e: '👟', s: 'Neo can find only one shoe.', zh: 'Neo 只找到一只鞋。' },
      { e: '🛏️', s: 'Not under the bed.', zh: '床底下没有。' },
      { e: '🛋️', s: 'Not under the sofa.', zh: '沙发底下也没有。' },
      { e: '🐶', s: 'The dog looks very happy.', zh: '小狗看起来特别开心。' },
      { e: '🦴', s: 'He has the shoe in his mouth!', zh: '鞋子在他嘴里！' },
      { e: '😂', s: 'Neo laughs and takes it back.', zh: 'Neo 笑着把鞋拿回来。' },
      { e: '🚪', s: 'Now they can go outside.', zh: '现在他们可以出门啦。' }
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
  },
  {
    id: 'wash-my-hands', title: 'Wash My Hands', zh: '洗洗手', e: '🧼', color: '#06b6d4',
    lines: [
      'Water on and soap in hand,',
      'Rub them round like rolling sand.',
      'Under, over, in between,',
      'Ten small fingers, shiny clean!'
    ]
  },
  {
    id: 'five-little-fish', title: 'Five Little Fish', zh: '五条小鱼', e: '🐟', color: '#0891b2',
    lines: [
      'Five little fish swim out to play,',
      'Over the rock and far away.',
      'One saw a shark and shouted "Run!"',
      'Now four little fish are having fun.'
    ]
  },
  {
    id: 'snow-day', title: 'Snow Day', zh: '下雪天', e: '❄️', color: '#64748b',
    lines: [
      'Snow on the road, snow on the tree,',
      'Snow on my hat and snow on me.',
      'Cold little nose and warm red cheek,',
      'Crunch goes the snow beneath my feet!'
    ]
  },
  {
    id: 'my-two-feet', title: 'My Two Feet', zh: '我的两只脚', e: '👟', color: '#22c55e',
    lines: [
      'My two feet can walk to school,',
      'My two feet can kick a ball.',
      'My two feet can jump so high,',
      'My two feet can stand up tall!'
    ]
  },
  {
    id: 'colours-around', title: 'Colours All Around', zh: '到处都是颜色', e: '🌈', color: '#a855f7',
    lines: [
      'Red is the apple, green is the tree,',
      'Blue is the sky and blue is the sea.',
      'Yellow the sun and brown the ground,',
      'Colours, colours all around!'
    ]
  }
];
