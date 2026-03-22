import test from "node:test";
import assert from "node:assert/strict";
import {
  compareUsernames,
  normalizeUsername,
  parseUsernamesFromContent
} from "../src/parser.js";

test("normalizeUsername handles urls and @ prefixes", () => {
  assert.equal(
    normalizeUsername("https://www.instagram.com/_u/Example.User/"),
    "example.user"
  );
  assert.equal(normalizeUsername("@Test_Name"), "test_name");
  assert.equal(
    normalizeUsername("__deleted__bhiebeabdbcbaaabj"),
    ""
  );
});

test("parseUsernamesFromContent extracts usernames from Instagram following html", () => {
  const html = `
    <html>
      <body>
        <h2 class="_a6-h">alice.test</h2>
        <h2 class="_a6-h">Bob_123</h2>
      </body>
    </html>
  `;

  const result = parseUsernamesFromContent(html, "following.html");

  assert.equal(result.format, "instagram-html-following");
  assert.deepEqual(result.usernames, ["alice.test", "bob_123"]);
});

test("parseUsernamesFromContent extracts usernames from Instagram followers html", () => {
  const html = `
    <html>
      <body>
        <a href="https://www.instagram.com/alice.test">alice.test</a>
        <a href="https://www.instagram.com/bob_123">bob_123</a>
      </body>
    </html>
  `;

  const result = parseUsernamesFromContent(html, "followers_1.html");

  assert.equal(result.format, "instagram-html-followers");
  assert.deepEqual(result.usernames, ["alice.test", "bob_123"]);
});

test("parseUsernamesFromContent supports JSON and loose text", () => {
  const json = JSON.stringify([
    {
      string_list_data: [
        { href: "https://www.instagram.com/alice.test/", value: "alice.test" }
      ]
    }
  ]);
  const text = "alice.test\n@bob_123\nhttps://www.instagram.com/carla.dev/";

  assert.deepEqual(parseUsernamesFromContent(json, "followers.json").usernames, [
    "alice.test"
  ]);
  assert.deepEqual(parseUsernamesFromContent(text, "manual.txt").usernames, [
    "alice.test",
    "bob_123",
    "carla.dev"
  ]);
});

test("compareUsernames returns only non reciprocal usernames", () => {
  const comparison = compareUsernames({
    following: ["alice", "bob", "carla"],
    followers: ["carla", "alice", "dario"]
  });

  assert.deepEqual(comparison.nonFollowers, ["bob"]);
  assert.deepEqual(comparison.counts, {
    following: 3,
    followers: 3,
    nonFollowers: 1
  });
});
