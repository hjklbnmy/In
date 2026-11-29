import assert from "node:assert/strict";
import test from "node:test";
import { normalizeRecords, parseCSV, parseJSON, summarize } from "../data.mjs";

test("parses quoted CSV fields and ignores non-aggregate columns", () => {
  const records = parseCSV(
    'date,topic,category,sentiment,posts,comments,votes,user_id\n2026-11-28,"食堂, 新品",校园生活,positive,2,3,4,private-id'
  );
  assert.equal(records.length, 1);
  assert.equal(records[0].topic, "食堂, 新品");
  assert.equal(records[0].posts + records[0].comments + records[0].votes, 9);
  assert.equal("user_id" in records[0], false);
});

test("accepts a JSON records object and rejects invalid sentiment or dates", () => {
  const records = parseJSON(JSON.stringify({
    records: [
      { date: "2026-11-28", topic: "图书馆", sentiment: "neutral", posts: 1 },
      { date: "2026-02-30", topic: "无效日期", sentiment: "positive" },
      { date: "2026-11-28", topic: "未知情绪", sentiment: "unknown" }
    ]
  }));
  assert.equal(records.length, 1);
  assert.throws(() => normalizeRecords([{ date: "bad", topic: "x", sentiment: "positive" }]), /没有找到有效记录/);
});

test("summarizes engagement, sentiment, and topic volume at group level", () => {
  const summary = summarize([
    { date: "2026-11-27", topic: "食堂", sentiment: "positive", category: "生活", posts: 1, comments: 2, votes: 3 },
    { date: "2026-11-28", topic: "图书馆", sentiment: "negative", category: "学习", posts: 1, comments: 1, votes: 0 }
  ]);
  assert.equal(summary.interactions, 8);
  assert.equal(summary.moodScore, 50);
  assert.equal(summary.topics[0].name, "食堂");
  assert.equal(summary.topicCount, 2);
});

test("rejects malformed CSV quoting and enforces a row limit", () => {
  assert.throws(() => parseCSV('date,topic,sentiment\n2026-11-28,"unfinished,positive'), /未闭合/);
  assert.throws(
    () => normalizeRecords(Array.from({ length: 10001 }, () => ({ date: "2026-11-28", topic: "话题", sentiment: "positive" }))),
    /最多导入/
  );
});
