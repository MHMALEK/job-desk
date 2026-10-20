import assert from "node:assert/strict";
import test from "node:test";
import { parseHTML } from "linkedom";
import { fillApplication, splitName } from "../src/fill.ts";

const person = {
  ...splitName("Ada Lovelace"),
  email: "ada@example.com",
  phone: "+31 6 00000000",
  linkedin: "https://linkedin.com/in/ada",
  github: "https://github.com/ada",
  website: "https://ada.example",
  location: "Amsterdam",
  coverLetter: "I build careful systems.",
};

test("greenhouse fields get the split name, contact details, and cover letter", () => {
  const { document } = parseHTML(`
    <form>
      <label for="first_name">First name</label><input id="first_name" name="first_name" />
      <label for="last_name">Last name</label><input id="last_name" name="last_name" />
      <label for="email">Email</label><input id="email" name="email" />
      <label for="phone">Phone</label><input id="phone" name="phone" />
      <label for="job_application_location">Location</label><input id="job_application_location" />
      <label for="cover_letter">Cover letter</label><textarea id="cover_letter"></textarea>
      <label for="resume">Resume/CV</label><input id="resume" type="file" />
      <label for="work_auth">Are you authorized to work? *</label><input id="work_auth" required />
    </form>
  `);
  const result = fillApplication(document, person);
  assert.equal(document.getElementById("first_name").value, "Ada");
  assert.equal(document.getElementById("last_name").value, "Lovelace");
  assert.equal(document.getElementById("email").value, "ada@example.com");
  assert.equal(document.getElementById("phone").value, "+31 6 00000000");
  assert.equal(document.getElementById("cover_letter").value, "I build careful systems.");
  assert.equal(document.getElementById("job_application_location").value, "Amsterdam");
  assert.ok(result.filled.includes("First name"));
  assert.ok(result.skipped.some((item) => item.includes("Resume")));
  assert.ok(result.skipped.some((item) => item.includes("authorized")));
});

test("lever uses one name field and keeps linkedin out of the website field", () => {
  const { document } = parseHTML(`
    <form>
      <label for="name">Full name</label><input id="name" name="name" />
      <label for="email">Email</label><input id="email" name="email" />
      <label for="urls-linkedin">LinkedIn</label><input id="urls-linkedin" name="urls[LinkedIn]" />
      <label for="urls-github">GitHub</label><input id="urls-github" name="urls[GitHub]" />
      <label for="urls-portfolio">Portfolio</label><input id="urls-portfolio" name="urls[Portfolio]" />
      <label for="comments">Additional information</label><textarea id="comments" name="comments"></textarea>
    </form>
  `);
  fillApplication(document, person);
  assert.equal(document.getElementById("name").value, "Ada Lovelace");
  assert.equal(document.getElementById("urls-linkedin").value, "https://linkedin.com/in/ada");
  assert.equal(document.getElementById("urls-portfolio").value, "https://ada.example");
  assert.equal(document.getElementById("comments").value, "I build careful systems.");
});

test("ashby system fields match on autocomplete", () => {
  const { document } = parseHTML(`
    <form>
      <input id="n" autocomplete="name" />
      <input id="e" autocomplete="email" />
      <input id="p" autocomplete="tel" />
    </form>
  `);
  fillApplication(document, person);
  assert.equal(document.getElementById("n").value, "Ada Lovelace");
  assert.equal(document.getElementById("e").value, "ada@example.com");
  assert.equal(document.getElementById("p").value, "+31 6 00000000");
});
