const lessons = lessonGroups.flatMap(group => group.split(' '));
const storageKey = 'study365-progress-v1';
const bonusKey = 'study365-missed-bonus-v1';
const hitsRequired = 3;
const ui = Object.fromEntries(
  [...document.querySelectorAll('[id]')].map(element => [element.id, element])
);

function readProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved) && saved.length <= lessons.length &&
        saved.every((item, index) => item && /^\d{4}-\d{2}-\d{2}$/.test(item.day) &&
          (item.stars === 1 || item.stars === 2) &&
          (index === 0 || item.day > saved[index - 1].day))) {
      return saved;
    }
  } catch {
    ui.storage.textContent = '无法读取已保存的进度。';
  }
  return [];
}

function today() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0')
  ].join('-');
}

let progress = readProgress();
let phase = 'study';
let hits = 0;
let waveTimer;
let bonusLost = false;

function loseBonus() {
  bonusLost = true;
  try {
    localStorage.setItem(bonusKey, lessonDay);
  } catch {
    // Keep the current session playable when storage is unavailable.
  }
}

function lostBonusToday() {
  try {
    return localStorage.getItem(bonusKey) === lessonDay;
  } catch {
    return false;
  }
}
let lessonDay = today();
bonusLost = lostBonusToday();

function locked() {
  return progress.length > 0 && progress.at(-1).day >= today();
}

function shuffle(items) {
  for (let index = items.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [items[index], items[other]] = [items[other], items[index]];
  }
  return items;
}

function render() {
  clearTimeout(waveTimer);
  const total = progress.length;
  const finished = total === lessons.length;
  const waiting = locked();
  const index = Math.min(waiting ? total - 1 : total, lessons.length - 1);
  const word = lessons[index];
  const quiz = phase === 'quiz' && !waiting && !finished;
  const stage = ['常用基础', '生活词语', '阅读拓展'][Math.floor(index / 100)];

  ui.stars.textContent = '★ ' + progress.reduce((sum, item) => sum + item.stars, 0);
  ui.count.textContent = '已认识 ' + total + ' / ' + lessons.length + ' 字';
  ui.stage.textContent = stage;
  ui.progress.value = total;
  ui.label.textContent = '第 ' + (index + 1) + ' 课';
  ui.title.textContent = finished ? '300 字挑战完成！' :
    waiting ? '今日已点亮' : quiz ? '敲中识字地鼠' : '认识今天的字';
  ui.intro.textContent = finished ? '你已经集齐了全部汉字。' :
    waiting ? '明天再来解锁下一课。' :
    quiz ? '找出能补全词语的字，敲中 ' + hitsRequired + ' 次。' : '读一读这个字，再读一读它组成的词语。';
  ui.character.hidden = quiz;
  ui.character.textContent = word[0];
  ui.example.textContent = quiz ? '□' + word.slice(1) : word;
  ui.primary.hidden = finished || waiting;
  ui.primary.textContent = quiz ? '回看字卡' : '开始挑战';
  ui.audio.hidden = quiz || !('speechSynthesis' in window && 'SpeechSynthesisUtterance' in window);
  ui.round.hidden = !quiz;
  ui.round.textContent = '已敲中 ' + hits + ' / ' + hitsRequired;
  ui.options.hidden = !quiz;
  ui.options.replaceChildren();

  if (quiz) {
    const neighbors = lessons.slice(Math.max(0, index - 5), index + 6)
      .filter(item => item !== word);
    const moles = shuffle([word, ...shuffle(neighbors).slice(0, 2), null, null, null]);
    for (const choice of moles) {
      const hole = document.createElement('div');
      hole.className = 'hole';
      ui.options.append(hole);
      if (!choice) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'mole';
      button.setAttribute('aria-label', '敲 ' + choice[0]);
      const face = document.createElement('span');
      face.className = 'mole-face';
      face.setAttribute('aria-hidden', 'true');
      const tile = document.createElement('span');
      tile.className = 'mole-tile';
      tile.textContent = choice[0];
      button.append(face, tile);
      button.addEventListener('click', () => answer(choice === word, button));
      hole.append(button);
    }
    waveTimer = setTimeout(holdOrRefresh, 6500);

  }
}

function holdOrRefresh() {
  refreshDay();
  if (phase !== 'quiz') return;
  if (ui.options.contains(document.activeElement)) {
    waveTimer = setTimeout(holdOrRefresh, 1000);
    return;
  }
  render();
}

function refreshDay() {
  const current = today();
  if (current === lessonDay) return;
  lessonDay = current;
  phase = 'study';
  hits = 0;
  bonusLost = lostBonusToday();
  ui.feedback.textContent = '';
  render();
}

function answer(correct, button) {
  if (lessonDay !== today()) {
    refreshDay();
    return;
  }
  if (phase !== 'quiz' || locked()) return;
  if (!correct) {
    loseBonus();
    button.disabled = true;
    button.classList.add('miss');
    ui.feedback.textContent = '这只举的字不对，再找找！';
    ui.primary.focus();
    return;
  }
  hits++;
  if (hits < hitsRequired) {
    render();
    ui.feedback.textContent = '敲中啦！下一只地鼠在哪儿？';
    ui.primary.focus();
    return;
  }
  const stars = bonusLost || lostBonusToday() ? 1 : 2;
  progress.push({ day: lessonDay, stars });
  try {
    localStorage.setItem(storageKey, JSON.stringify(progress));
  } catch {
    ui.storage.textContent = '当前浏览器无法保存进度，关闭页面后可能丢失。';
  }
  phase = 'study';
  render();
  ui.feedback.textContent = '答对了！获得 ' + stars + ' 颗星。';
  ui.title.tabIndex = -1;
  ui.title.focus();
}

ui.primary.addEventListener('click', () => {
  if (lessonDay !== today()) refreshDay();
  if (locked()) return;
  if (phase === 'quiz') {
    loseBonus();
    phase = 'study';
    ui.feedback.textContent = '再读一读，准备好就回来挑战。';
  } else {
    phase = 'quiz';
    ui.feedback.textContent = '';
  }
  render();
  ui.primary.focus();
});

ui.audio.addEventListener('click', () => {
  const word = ui.example.textContent;
  const speech = new SpeechSynthesisUtterance(word[0] + '。' + word);
  speech.lang = 'zh-CN';
  speech.rate = 0.8;
  speech.onerror = event => {
    if (event.error !== 'canceled' && event.error !== 'interrupted') {
      ui.feedback.textContent = '设备暂时无法播放读音，可以继续看字练习。';
    }
  };
  speechSynthesis.cancel();
  speechSynthesis.speak(speech);
});

window.addEventListener('storage', event => {
  if (event.key !== storageKey && event.key !== null) return;
  progress = readProgress();
  phase = 'study';
  hits = 0;
  bonusLost = lostBonusToday();
  ui.feedback.textContent = '';
  render();
});
window.addEventListener('focus', refreshDay);
setInterval(refreshDay, 15000);
render();
