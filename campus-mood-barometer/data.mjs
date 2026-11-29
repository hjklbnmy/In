const MAX_RECORDS = 10000;
const MAX_COUNT = 1000000;
const SENTIMENTS = new Set(["positive", "neutral", "negative"]);

function cleanText(value, maxLength) {
  return String(value ?? "").trim().slice(0, maxLength);
}

function parseCount(value) {
  if (value === undefined || value === null || String(value).trim() === "") return 0;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(Math.floor(parsed), MAX_COUNT);
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function normalizeRecords(input) {
  if (!Array.isArray(input)) throw new Error("JSON 数据必须是记录数组，或包含 records 数组的对象。");
  if (input.length > MAX_RECORDS) throw new Error(`单次最多导入 ${MAX_RECORDS} 条聚合记录。`);

  const records = [];
  for (const item of input) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const date = cleanText(item.date, 10);
    const topic = cleanText(item.topic, 48);
    const sentiment = cleanText(item.sentiment, 16).toLowerCase();
    if (!isValidDate(date) || !topic || !SENTIMENTS.has(sentiment)) continue;
    records.push({
      date,
      topic,
      sentiment,
      category: cleanText(item.category, 32) || "校园生活",
      posts: parseCount(item.posts),
      comments: parseCount(item.comments),
      votes: parseCount(item.votes)
    });
    if (records.length > MAX_RECORDS) {
      throw new Error(`有效记录超过 ${MAX_RECORDS} 条，已停止导入。`);
    }
  }
  if (records.length === 0) {
    throw new Error("没有找到有效记录。请检查日期、话题和 sentiment 字段。");
  }
  return records;
}

export function parseCSV(source) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  const text = String(source).replace(/^\uFEFF/, "");

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
      }
    } else if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === ",") {
      row.push(field);
      field = "";
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }
  if (quoted) throw new Error("CSV 文件包含未闭合的引号。");
  row.push(field);
  if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  if (rows.length < 2) throw new Error("CSV 至少需要一行表头和一条数据。");

  const headers = rows[0].map((header) => header.trim().toLowerCase());
  const required = ["date", "topic", "sentiment"];
  const missing = required.filter((name) => !headers.includes(name));
  if (missing.length) throw new Error(`CSV 缺少必需列：${missing.join(", ")}。`);

  const records = rows.slice(1).map((cells) => {
    const record = {};
    for (const [column, name] of headers.entries()) {
      if (["date", "topic", "sentiment", "category", "posts", "comments", "votes"].includes(name)) {
        record[name] = cells[column] ?? "";
      }
    }
    return record;
  });
  return normalizeRecords(records);
}

export function parseJSON(source) {
  let parsed;
  try {
    parsed = JSON.parse(source);
  } catch {
    throw new Error("无法读取 JSON。请确认文件格式正确。");
  }
  const records = Array.isArray(parsed) ? parsed : parsed?.records;
  return normalizeRecords(records);
}

function utcDayOffset(date, offset) {
  const result = new Date(`${date}T00:00:00.000Z`);
  result.setUTCDate(result.getUTCDate() + offset);
  return result.toISOString().slice(0, 10);
}

function interactionCount(record) {
  return record.posts + record.comments + record.votes;
}

export function summarize(records, days = 7) {
  if (!records.length) throw new Error("没有可供汇总的记录。");
  const lastDate = records.reduce((latest, record) => record.date > latest ? record.date : latest, records[0].date);
  const dayCount = days === 14 ? 14 : 7;
  const firstDate = utcDayOffset(lastDate, -(dayCount - 1));
  const filtered = records.filter((record) => record.date >= firstDate && record.date <= lastDate);
  const daily = new Map();
  const topics = new Map();
  const sentimentWeights = { positive: 0, neutral: 0, negative: 0 };
  let interactions = 0;

  for (const record of filtered) {
    const volume = interactionCount(record);
    const weight = volume || 1;
    interactions += volume;
    sentimentWeights[record.sentiment] += weight;

    const day = daily.get(record.date) ?? { positive: 0, negative: 0, neutral: 0, records: 0 };
    day[record.sentiment] += weight;
    day.records += 1;
    daily.set(record.date, day);

    const topic = topics.get(record.topic) ?? { name: record.topic, category: record.category, volume: 0 };
    topic.volume += volume;
    topics.set(record.topic, topic);
  }

  const totalWeight = Object.values(sentimentWeights).reduce((sum, value) => sum + value, 0);
  const moodScore = sentimentWeights.positive + sentimentWeights.negative
    ? Math.round((sentimentWeights.positive / (sentimentWeights.positive + sentimentWeights.negative)) * 100)
    : 50;
  const trend = [];
  for (let offset = 0; offset < dayCount; offset += 1) {
    const date = utcDayOffset(firstDate, offset);
    const day = daily.get(date) ?? { positive: 0, negative: 0, neutral: 0, records: 0 };
    const score = day.positive + day.negative
      ? Math.round((day.positive / (day.positive + day.negative)) * 100)
      : 50;
    trend.push({ date, score, records: day.records });
  }

  const rankedTopics = [...topics.values()].sort((left, right) => right.volume - left.volume || left.name.localeCompare(right.name));
  const sentiment = Object.fromEntries(
    Object.entries(sentimentWeights).map(([name, weight]) => [name, totalWeight ? Math.round((weight / totalWeight) * 100) : 0])
  );
  const negativeShare = totalWeight ? sentimentWeights.negative / totalWeight : 0;

  return {
    firstDate,
    lastDate,
    dayCount,
    records: filtered.length,
    interactions,
    topicCount: topics.size,
    moodScore,
    sentiment,
    negativeShare,
    trend,
    topics: rankedTopics
  };
}
