const ALL_STORIES_VALUE = "";

const FALLBACK_TOPICS = [
  {
    id: "fallback-classics",
    headline: "A classic bluff, suitable for any occasion",
    phrases: [
      "Did you see that ludicrous display last night?",
      "What was Wenger thinking, sending Walcott on that early?",
      "The thing about Arsenal is, they always try and walk it in!",
    ],
  },
];

const REVEAL_DELAY_MS = 220;

const phraseList = document.getElementById("phrase-list");
const hitCount = document.getElementById("hit-count");
const matchSelect = document.getElementById("match-select");
const headTemplate = document.getElementById("avatar-head");
const ballTemplate = document.getElementById("avatar-ball");

let topics = [];

function buildBubbleRow(phrase, index) {
  const isLeft = index % 2 === 0;

  const row = document.createElement("div");
  row.className = `bubble-row ${isLeft ? "bubble-row--left" : "bubble-row--right"}`;
  row.style.animationDelay = `${index * REVEAL_DELAY_MS}ms`;

  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.append((isLeft ? headTemplate : ballTemplate).content.cloneNode(true));

  const bubble = document.createElement("p");
  bubble.className = `bubble ${isLeft ? "bubble--green" : "bubble--pink"}`;
  bubble.textContent = phrase;

  row.append(avatar, bubble);

  return row;
}

function renderPhrases(phrases) {
  phraseList.replaceChildren();

  if (phrases.length === 0) {
    const empty = document.createElement("p");
    empty.className = "loading";
    empty.textContent = "No bluffs available just now. Do come back later.";
    phraseList.append(empty);
    return;
  }

  phrases.forEach((phrase, index) => {
    phraseList.append(buildBubbleRow(phrase, index));
  });
}

function renderSelectedStory() {
  if (matchSelect.value === ALL_STORIES_VALUE) {
    renderPhrases(topics.flatMap((topic) => topic.phrases));
    return;
  }

  const selected = topics.find((topic) => topic.id === matchSelect.value);
  renderPhrases(selected ? selected.phrases : []);
}

function populateMatchMenu() {
  matchSelect.replaceChildren();

  const allOption = document.createElement("option");
  allOption.value = ALL_STORIES_VALUE;
  allOption.textContent = "All recent stories";
  matchSelect.append(allOption);

  topics.forEach((topic) => {
    const option = document.createElement("option");
    option.value = topic.id;
    option.textContent = topic.headline;
    matchSelect.append(option);
  });
}

async function loadPhrases() {
  try {
    const response = await fetch("/api/topics");

    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}`);
    }

    const data = await response.json();
    topics = Array.isArray(data.topics) ? data.topics : [];
  } catch {
    topics = FALLBACK_TOPICS;
  }

  populateMatchMenu();
  renderSelectedStory();
}

async function loadHitCount() {
  try {
    const response = await fetch("/api/hits");

    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}`);
    }

    const data = await response.json();
    hitCount.textContent = String(data.count).padStart(6, "0");
  } catch {
    hitCount.textContent = "??????";
  }
}

matchSelect.addEventListener("change", renderSelectedStory);

loadPhrases();
loadHitCount();
