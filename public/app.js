const FALLBACK_TOPICS = [
  {
    id: "fallback-classics",
    headline: "A classic bluff, suitable for any occasion",
    summary: "A classic bluff, suitable for any occasion",
    phrases: [
      "Did you see that ludicrous display last night?",
      "What was Wenger thinking, sending Walcott on that early?",
      "The thing about Arsenal is, they always try and walk it in!",
    ],
  },
];

const DEFAULT_PHRASES = [
  "Did you see that ludicrous display last night?",
  "What was Wenger doing sending Walcott on that early?",
  "Thing about Arsenal, they always try and walk it in.",
];

const REVEAL_DELAY_MS = 220;

const phraseList = document.getElementById("phrase-list");
const hitCount = document.getElementById("hit-count");
const dropdownTrigger = document.getElementById("story-dropdown-trigger");
const dropdownTriggerText = dropdownTrigger.querySelector(".story-dropdown-trigger-text");
const dropdownList = document.getElementById("story-dropdown-list");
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

function ordinalSuffix(day) {
  if (day % 10 === 1 && day !== 11) return "st";
  if (day % 10 === 2 && day !== 12) return "nd";
  if (day % 10 === 3 && day !== 13) return "rd";
  return "th";
}

function formatOrdinalDate(pubDate) {
  const date = new Date(pubDate);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const day = date.getUTCDate();
  const month = date.toLocaleString("en-GB", { month: "long", timeZone: "UTC" });
  const year = date.getUTCFullYear();

  return `${day}${ordinalSuffix(day)} ${month} ${year}`;
}

function optionLabel(topic) {
  const date = formatOrdinalDate(topic.pubDate);

  return date ? `${topic.summary}, ${date}` : topic.summary;
}

function populateMatchMenu() {
  dropdownList.replaceChildren();

  topics.forEach((topic) => {
    const option = document.createElement("li");
    option.className = "story-dropdown-option";
    option.setAttribute("role", "option");
    option.setAttribute("tabindex", "-1");
    option.dataset.topicId = topic.id;
    option.textContent = optionLabel(topic);
    dropdownList.append(option);
  });
}

function getOptionElements() {
  return Array.from(dropdownList.querySelectorAll(".story-dropdown-option"));
}

function isDropdownOpen() {
  return !dropdownList.hidden;
}

function openDropdown() {
  if (isDropdownOpen()) {
    return;
  }

  dropdownList.hidden = false;
  dropdownTrigger.setAttribute("aria-expanded", "true");

  const options = getOptionElements();
  const current =
    options.find((option) => option.classList.contains("story-dropdown-option--selected")) ??
    options[0];

  current?.focus();
}

function closeDropdown({ refocusTrigger = false } = {}) {
  if (!isDropdownOpen()) {
    return;
  }

  dropdownList.hidden = true;
  dropdownTrigger.setAttribute("aria-expanded", "false");

  if (refocusTrigger) {
    dropdownTrigger.focus();
  }
}

function selectTopic(topic) {
  getOptionElements().forEach((option) => {
    option.classList.toggle(
      "story-dropdown-option--selected",
      option.dataset.topicId === topic.id,
    );
  });

  dropdownTriggerText.textContent = optionLabel(topic);
  renderPhrases(topic.phrases);
  closeDropdown({ refocusTrigger: true });
}

function selectTopicById(topicId) {
  const topic = topics.find((candidate) => candidate.id === topicId);

  if (topic) {
    selectTopic(topic);
  }
}

function focusOptionByOffset(offset) {
  const options = getOptionElements();

  if (options.length === 0) {
    return;
  }

  const currentIndex = options.indexOf(document.activeElement);
  const nextIndex =
    currentIndex === -1
      ? 0
      : (currentIndex + offset + options.length) % options.length;

  options[nextIndex]?.focus();
}

dropdownTrigger.addEventListener("click", () => {
  if (isDropdownOpen()) {
    closeDropdown();
  } else {
    openDropdown();
  }
});

dropdownTrigger.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    openDropdown();
  }
});

dropdownList.addEventListener("click", (event) => {
  const option = event.target.closest(".story-dropdown-option");

  if (option) {
    selectTopicById(option.dataset.topicId);
  }
});

dropdownList.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown") {
    event.preventDefault();
    focusOptionByOffset(1);
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    focusOptionByOffset(-1);
  } else if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    const option = document.activeElement;

    if (option?.classList.contains("story-dropdown-option")) {
      selectTopicById(option.dataset.topicId);
    }
  } else if (event.key === "Escape") {
    event.preventDefault();
    closeDropdown({ refocusTrigger: true });
  }
});

document.addEventListener("click", (event) => {
  if (isDropdownOpen() && !event.target.closest(".story-dropdown")) {
    closeDropdown();
  }
});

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
  dropdownTriggerText.textContent = "Pick a recent story…";
  renderPhrases(DEFAULT_PHRASES);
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

loadPhrases();
loadHitCount();
