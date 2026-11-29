import { normalizeRecords, parseCSV, parseJSON, summarize } from "./data.mjs";

const elements = {
  status: document.querySelector("#data-status"),
  dateRange: document.querySelector("#date-range-label"),
  range: document.querySelector("#range-select"),
  file: document.querySelector("#file-input"),
  moodScore: document.querySelector("#mood-score"),
  moodLabel: document.querySelector("#mood-label"),
  interactions: document.querySelector("#total-interactions"),
  recordCount: document.querySelector("#record-count"),
  topicCount: document.querySelector("#topic-count"),
  topTopic: document.querySelector("#top-topic"),
  topTopicVolume: document.querySelector("#top-topic-volume"),
  trend: document.querySelector("#trend-chart"),
  emotions: document.querySelector("#emotion-breakdown"),
  topics: document.querySelector("#topic-list"),
  reportTitle: document.querySelector("#report-title"),
  reportCopy: document.querySelector("#report-copy"),
  reportAdvice: document.querySelector("#report-advice"),
  alertTitle: document.querySelector("#alert-title"),
  alertCopy: document.querySelector("#alert-copy")
};

const sentimentLabels = {
  positive: { label: "积极", color: "positive" },
  neutral: { label: "中性", color: "neutral" },
  negative: { label: "消极", color: "negative" }
};

let records = [];
function formatNumber(value) {
  return new Intl.NumberFormat("zh-CN").format(value);
}

function setStatus(message, state = "ready") {
  elements.status.textContent = message;
  elements.status.dataset.state = state;
}

function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function renderTrend(trend) {
  elements.trend.replaceChildren();
  const width = 720;
  const height = 250;
  const padding = { top: 16, right: 18, bottom: 34, left: 42 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");

  for (const value of [25, 50, 75, 100]) {
    const y = padding.top + plotHeight * (1 - value / 100);
    const line = document.createElementNS(svg.namespaceURI, "line");
    line.setAttribute("x1", String(padding.left));
    line.setAttribute("x2", String(width - padding.right));
    line.setAttribute("y1", String(y));
    line.setAttribute("y2", String(y));
    line.setAttribute("class", "chart-gridline");
    svg.append(line);
    const label = document.createElementNS(svg.namespaceURI, "text");
    label.setAttribute("x", String(padding.left - 10));
    label.setAttribute("y", String(y + 4));
    label.setAttribute("text-anchor", "end");
    label.setAttribute("class", "chart-axis-label");
    label.textContent = String(value);
    svg.append(label);
  }

  const points = trend.map((item, index) => {
    const x = trend.length === 1
      ? padding.left + plotWidth / 2
      : padding.left + (plotWidth * index) / (trend.length - 1);
    const y = padding.top + plotHeight * (1 - item.score / 100);
    return { x, y, item };
  });
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute("d", points.map((point, index) => `${index ? "L" : "M"} ${point.x} ${point.y}`).join(" "));
  path.setAttribute("class", "chart-line");
  svg.append(path);

  for (const point of points) {
    const dot = document.createElementNS(svg.namespaceURI, "circle");
    dot.setAttribute("cx", String(point.x));
    dot.setAttribute("cy", String(point.y));
    dot.setAttribute("r", "4.5");
    dot.setAttribute("class", "chart-point");
    const title = document.createElementNS(svg.namespaceURI, "title");
    title.textContent = `${point.item.date} · ${point.item.score} 分`;
    dot.append(title);
    svg.append(dot);

    const dateLabel = document.createElementNS(svg.namespaceURI, "text");
    dateLabel.setAttribute("x", String(point.x));
    dateLabel.setAttribute("y", String(height - 8));
    dateLabel.setAttribute("text-anchor", "middle");
    dateLabel.setAttribute("class", "chart-axis-label");
    dateLabel.textContent = point.item.date.slice(5).replace("-", "/");
    svg.append(dateLabel);
  }
  elements.trend.append(svg);
}

function renderEmotions(sentiment) {
  elements.emotions.replaceChildren();
  for (const key of ["positive", "neutral", "negative"]) {
    const item = sentimentLabels[key];
    const row = createElement("div", `emotion-row ${item.color}`);
    const label = createElement("div", "emotion-row-label");
    label.append(createElement("span", "", item.label), createElement("strong", "", `${sentiment[key]}%`));
    const track = createElement("div", "emotion-track");
    const fill = createElement("div", "emotion-fill");
    fill.style.width = `${sentiment[key]}%`;
    track.append(fill);
    row.append(label, track);
    elements.emotions.append(row);
  }
}

function renderTopics(topics) {
  elements.topics.replaceChildren();
  if (!topics.length) {
    elements.topics.append(createElement("p", "empty-message", "所选区间暂无可展示的话题。"));
    return;
  }
  const maxVolume = Math.max(1, topics[0].volume);
  for (const [index, topic] of topics.slice(0, 5).entries()) {
    const item = createElement("article", "topic-item");
    const rank = createElement("span", `topic-rank${index === 0 ? " is-first" : ""}`, String(index + 1).padStart(2, "0"));
    const detail = createElement("div", "topic-detail");
    const title = createElement("div", "topic-title-line");
    title.append(createElement("h3", "", topic.name), createElement("span", "topic-category", topic.category));
    const track = createElement("div", "topic-track");
    const fill = createElement("div", "topic-fill");
    fill.style.width = `${Math.max(3, (topic.volume / maxVolume) * 100)}%`;
    track.append(fill);
    detail.append(title, track);
    const volume = createElement("span", "topic-volume");
    volume.append(document.createTextNode(formatNumber(topic.volume)), createElement("small", "", " 互动"));
    item.append(rank, detail, volume);
    elements.topics.append(item);
  }
}

function renderReading(summary) {
  const topTopic = summary.topics[0]?.name ?? "校园日常";
  if (summary.moodScore >= 70) {
    elements.reportTitle.textContent = "晴光正好，灵感适合出门。";
    elements.reportCopy.textContent = `这周社区的正向讨论比较活跃，「${topTopic}」成为大家常驻的聊天气象。把好心情分一点给身边的人，校园频道继续保持轻盈。`;
    elements.reportAdvice.textContent = "分享一件小确幸";
  } else if (summary.moodScore >= 45) {
    elements.reportTitle.textContent = "云层路过，给日常留点余地。";
    elements.reportCopy.textContent = `最近的话题有晴有阴，「${topTopic}」最受关注。社区心情像一场普通的多云天，慢一点读完彼此的故事也不错。`;
    elements.reportAdvice.textContent = "给自己一点缓冲";
  } else {
    elements.reportTitle.textContent = "偶有阵雨，记得彼此撑伞。";
    elements.reportCopy.textContent = `这段时间社区讨论稍显低沉，「${topTopic}」是主要话题。天气签语只反映汇总样本，关心身边同学时记得尊重对方的感受。`;
    elements.reportAdvice.textContent = "温柔地问候朋友";
  }

  if (summary.negativeShare > 0.35) {
    elements.alertTitle.textContent = "近期负向讨论占比偏高";
    elements.alertCopy.textContent = `在当前汇总区间内，消极讨论权重约占 ${Math.round(summary.negativeShare * 100)}%。这只是演示阈值提醒，建议查看主题层面的上下文并由人工复核；不涉及任何个人判断。`;
  } else {
    elements.alertTitle.textContent = "暂未触发演示趋势阈值";
    elements.alertCopy.textContent = `当前区间消极讨论权重约占 ${Math.round(summary.negativeShare * 100)}%，低于演示提醒阈值。该提示基于合成聚合数据，不代表真实社区状况。`;
  }
}

function render() {
  if (!records.length) return;
  const summary = summarize(records, Number(elements.range.value));
  const moodName = summary.moodScore >= 70 ? "晴朗" : summary.moodScore >= 45 ? "多云" : "阵雨";
  elements.moodScore.textContent = String(summary.moodScore);
  elements.moodLabel.textContent = moodName;
  elements.interactions.textContent = formatNumber(summary.interactions);
  elements.recordCount.textContent = `${formatNumber(summary.records)} 条聚合记录`;
  elements.topicCount.textContent = String(summary.topicCount);
  elements.topTopic.textContent = summary.topics[0]?.name ?? "暂无话题";
  elements.topTopicVolume.textContent = `${formatNumber(summary.topics[0]?.volume ?? 0)} 次互动`;
  elements.dateRange.textContent = `${summary.firstDate.replaceAll("-", ".")} — ${summary.lastDate.replaceAll("-", ".")}`;
  renderTrend(summary.trend);
  renderEmotions(summary.sentiment);
  renderTopics(summary.topics);
  renderReading(summary);
}

elements.range.addEventListener("change", render);

elements.file.addEventListener("change", async (event) => {
  const [file] = event.target.files ?? [];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    setStatus("文件超过 5 MB，请使用更小的汇总文件。", "error");
    event.target.value = "";
    return;
  }
  const extension = file.name.split(".").pop()?.toLowerCase();
  try {
    const text = await file.text();
    const imported = extension === "csv"
      ? parseCSV(text)
      : extension === "json"
        ? parseJSON(text)
        : (() => { throw new Error("请选择 CSV 或 JSON 文件。"); })();
    records = imported;
    setStatus(`已在本地载入 ${formatNumber(records.length)} 条汇总记录`);
    render();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "导入失败，请检查文件内容。", "error");
  } finally {
    event.target.value = "";
  }
});

async function loadDemoData() {
  try {
    const response = await fetch("./data/demo-data.json");
    if (!response.ok) throw new Error(`演示数据载入失败（HTTP ${response.status}）。`);
    const dataset = await response.json();
    records = normalizeRecords(dataset.records);
    setStatus(`${dataset.label ?? "合成演示数据"} · ${records.length} 条群体汇总`);
    render();
  } catch (error) {
    setStatus(error instanceof Error ? error.message : "无法载入演示数据。", "error");
  }
}

loadDemoData();
