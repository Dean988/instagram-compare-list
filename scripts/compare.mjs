import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { compareUsernames, parseUsernamesFromContent } from "../src/parser.js";

const args = process.argv.slice(2);

if (args.length < 2) {
  console.error(
    "Usage: npm run compare -- <following-file> <followers-file> [extra-followers-file...]"
  );
  process.exit(1);
}

const [followingPath, ...followersPaths] = args;

async function loadFile(filePath) {
  const content = await readFile(filePath, "utf8");
  return parseUsernamesFromContent(content, basename(filePath));
}

const following = await loadFile(followingPath);
const followers = await Promise.all(followersPaths.map(loadFile));

const result = compareUsernames({
  following: following.usernames,
  followers: followers.flatMap((file) => file.usernames)
});

console.log(`Following: ${result.counts.following}`);
console.log(`Followers: ${result.counts.followers}`);
console.log(`Non followers: ${result.counts.nonFollowers}`);
console.log("");

for (const username of result.nonFollowers) {
  console.log(username);
}
