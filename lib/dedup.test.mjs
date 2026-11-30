import test from "node:test";
import assert from "node:assert/strict";
import { deduplicateEvents } from "./dedup.mjs";

const ev = (name, venue, town, source, extra = {}) => ({ name, date: "2026-10-08", venue, town, source, ...extra });

test("one event listed by several sources is merged", () => {
  const merged = deduplicateEvents([
    ev("Margaret Glaspy", "Assembly", "Kingston", "Chronogram"),
    ev("Margaret Glaspy", "Assembly Kingston", "Kingston, NY", "Instagram @assemblykingston", { time: "8:00 PM" }),
    ev("Margaret Glaspy live", null, "Kingston", "HVNY"),
  ]);
  assert.equal(merged.length, 1);
  assert.deepEqual(merged[0].sources.sort(), ["Chronogram", "HVNY", "Instagram @assemblykingston"]);
  assert.equal(merged[0].time, "8:00 PM");
});

test("same-named events at different places stay separate", () => {
  const merged = deduplicateEvents([
    ev("Trivia Night", "Awestruck Sidney Taproom", "Sidney", "Instagram @awestruckciders"),
    ev("Trivia Night", "Phoenicia Diner", "Mt. Tremper", "Instagram @someone"),
    ev("Trivia Night", "Keegan Ales", "Kingston", "Chronogram"),
  ]);
  assert.equal(merged.length, 3);
  assert.equal(merged.find((e) => e.venue === "Awestruck Sidney Taproom").town, "Sidney");
});

test("same town, different venues: only a specific name merges", () => {
  const specific = deduplicateEvents([
    ev("Hudson Oktoberfest presented by Upper Depot Brewing", "Upper Depot Brewing", "Hudson", "Instagram @lastingjoybrewery"),
    ev("Hudson Oktoberfest presented by Upper Depot Brewing", "Basilica Hudson", "Hudson", "Chronogram"),
  ]);
  assert.equal(specific.length, 1);
  const generic = deduplicateEvents([
    ev("Open Mic", "Tubby's", "Kingston", "Instagram @tubbyskingston"),
    ev("Open Mic", "Rough Draft Bar & Books", "Kingston", "Instagram @roughdraftny"),
  ]);
  assert.equal(generic.length, 2);
});

test("the Instagram copy leads a merge, whichever source is seen first", () => {
  for (const order of [[0, 1], [1, 0]]) {
    const copies = [
      ev("Vintage & Antiques Sale", "Delhi Fairgrounds", "Delhi", "Great Western Catskills", {
        description: "Vintage and antiques sale, silver, porcelain, glass, paper ephemera and more from regional dealers.",
        url: "https://tockify.com/greatwesterncatskills/detail/5913/1791648000000",
      }),
      ev("Vintage & Antiques Sale", null, "Delhi", "Instagram @delhi.ny", {
        description: "Our fall sale is back! 40 dealers, hot cider, and a bake sale for the library.",
        url: "https://www.instagram.com/p/abc/",
        time: "10:00 AM",
      }),
    ];
    const [merged] = deduplicateEvents(order.map((i) => copies[i]));
    assert.equal(merged.description, "Our fall sale is back! 40 dealers, hot cider, and a bake sale for the library.");
    assert.equal(merged.url, "https://www.instagram.com/p/abc/");
    assert.equal(merged.time, "10:00 AM");
    // The listing still fills in what the post leaves out.
    assert.equal(merged.venue, "Delhi Fairgrounds");
    assert.deepEqual(merged.sources, ["Instagram @delhi.ny", "Great Western Catskills"]);
  }
});

test("one account's copies of an event merge despite punctuation and a wrong town", () => {
  const ig = "Instagram @livingstonmanorny";
  const merged = deduplicateEvents([
    ev("Very Scary Manor", "Livingston Legacy", "Livingston", ig, {
      time: "12:00 PM", description: "Join us for a day of spooktacular happenings.",
    }),
    ev("Very Scary Manor!", "Main Street and Pleasant Street", "Livingston Manor", ig, {
      time: "12:00 PM",
      description: "Join the Chamber of Commerce for an afternoon of fall food, local crafts, pumpkin painting, games and more!",
    }),
    ev("Very Scary Manor", "Livingston Manor", "Livingston Manor", ig, {
      description: "Join us for a new Halloween event with market vendors.",
    }),
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].town, "Livingston Manor");
  assert.equal(merged[0].venue, "Main Street and Pleasant Street");
  assert.equal(merged[0].time, "12:00 PM");
  assert.match(merged[0].description, /Chamber of Commerce/);
});

test("listings of one show merge and keep the title naming the act", () => {
  const merged = deduplicateEvents([
    ev("Next Stop Comedy at Return Brewing Outpost! - Catskill, NY", "Return Brewing Outpost", "Catskill", "AllEvents.in", { time: "8:00 PM" }),
    ev("Next Stop Comedy Night", "Return Brewing", "Catskill", "Return Brewing", { time: "8:00 PM" }),
    ev("Next Stop Comedy: Giancarlo Biondino", "Return Brewing Outpost", "Catskill", "Instagram @returnoutpost", { time: "8 PM" }),
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].name, "Next Stop Comedy: Giancarlo Biondino");
  assert.equal(merged[0].venue, "Return Brewing Outpost");
  assert.equal(merged[0].sources.length, 3);
});

test("unrelated events, or the same title at other times or places, stay separate", () => {
  const sameVenue = deduplicateEvents([
    ev("Next Stop Comedy Night", "Return Brewing Outpost", "Catskill", "Instagram @returnoutpost", { time: "8:00 PM" }),
    ev("Trivia Night", "Return Brewing Outpost", "Catskill", "Instagram @returnoutpost", { time: "8:00 PM" }),
    ev("Karaoke with DJ Sam", "Return Brewing Outpost", "Catskill", "Instagram @returnoutpost"),
  ]);
  assert.equal(sameVenue.length, 3);
  const otherTime = deduplicateEvents([
    ev("Next Stop Comedy", "Return Brewing Outpost", "Catskill", "AllEvents.in", { time: "6:00 PM" }),
    ev("Next Stop Comedy: Late Show", "Return Brewing Outpost", "Catskill", "AllEvents.in", { time: "9:00 PM" }),
  ]);
  assert.equal(otherTime.length, 2);
  const otherTown = deduplicateEvents([
    ev("Next Stop Comedy at Return Brewing! - Hudson, NY", "Return Brewing", "Hudson", "AllEvents.in", { time: "8:00 PM" }),
    ev("Next Stop Comedy: Giancarlo Biondino", "Return Brewing Outpost", "Catskill", "Instagram @returnoutpost", { time: "8:00 PM" }),
  ]);
  assert.equal(otherTown.length, 2);
});

test("a festival and a sub-event at another venue in town stay separate", () => {
  const merged = deduplicateEvents([
    ev("Dickens on the Delaware", "Callicoon, N.Y.", "Callicoon", "AllEvents.in"),
    ev("Dickens on Delaware Photo Sessions with Santa", "Western Inn", "Callicoon", "AllEvents.in"),
  ]);
  assert.equal(merged.length, 2);
});

test("a merge keeps what earlier stages found, with the town it goes with", () => {
  const ig = "Instagram @livingstonmanorny";
  const [merged] = deduplicateEvents([
    ev("Very Scary Manor", "Livingston Legacy", "Livingston", ig, { _state: "NY", sourceUrl: "https://www.instagram.com/livingstonmanorny/" }),
    ev("Very Scary Manor!", "Main Street and Pleasant Street", "Livingston Manor", ig, { _state: "NY", _landmark: "Main Street" }),
    ev("Very Scary Manor", "Livingston Manor", "Livingston Manor", ig, { address: "Main St, Livingston Manor" }),
  ]);
  assert.equal(merged.town, "Livingston Manor");
  assert.equal(merged._landmark, "Main Street");
  assert.equal(merged.address, "Main St, Livingston Manor");
  assert.equal(merged.source, undefined);
  assert.deepEqual(merged.sources, [ig]);
});

test("a named venue beats a bare street address", () => {
  const [merged] = deduplicateEvents([
    ev("Art In Sixes Opening Party", "37 Main St, Narrowsburg, NY 12764", "Narrowsburg", "AllEvents.in"),
    ev("Art In Sixes Opening Party", "Delaware Valley Arts Alliance", "Narrowsburg", "welcometonarrowsburg.com", { time: "3:00 PM" }),
  ]);
  assert.equal(merged.venue, "Delaware Valley Arts Alliance");
});

test("a listing with an address for a venue merges with the venue's own post", () => {
  const merged = deduplicateEvents([
    ev("Pokey Lafarge and Cicada Rhythm at Assembly - Kingston, NY", "236 Wall Street, 3rd Floor, Kingston, NY 12401", "Kingston", "AllEvents.in"),
    ev("Pokey LaFarge & Cicada Rhythm", "Assembly Kingston", "Kingston", "Instagram @assemblykingston", { time: "8:00 PM" }),
    ev("Rickie Lee Jones", "Bearsville Theater", "Woodstock", "Bearsville Theater", { time: "8:00 PM" }),
    ev("An Evening with Rickie Lee Jones", "291 Tinker St, Woodstock, NY 12498", "Woodstock", "AllEvents.in"),
    ev("Cosmic Charlie Brown Christmas ft. Jason Crosby, Johnny Kimock, & Kevin Reilly", "Bearsville Theater", "Woodstock", "Bearsville Theater"),
    ev("Cosmic Charlie Brown Christmas featuring Jason Crosby", "291 Tinker St, Woodstock, NY 12498", "Woodstock", "AllEvents.in"),
  ]);
  assert.deepEqual(merged.map((e) => [e.name, e.venue]), [
    ["Pokey LaFarge & Cicada Rhythm", "Assembly Kingston"],
    ["An Evening with Rickie Lee Jones", "Bearsville Theater"],
    ["Cosmic Charlie Brown Christmas ft. Jason Crosby, Johnny Kimock, & Kevin Reilly", "Bearsville Theater"],
  ]);
});

test("an address venue doesn't merge unrelated titles or other towns", () => {
  const merged = deduplicateEvents([
    ev("Open Mic", "236 Wall Street, Kingston", "Kingston", "AllEvents.in"),
    ev("Open Mic", "Rough Draft Bar & Books", "Kingston", "Instagram @roughdraftny"),
    ev("Pokey LaFarge & Cicada Rhythm", "236 Wall Street", "Kingston", "AllEvents.in"),
    ev("Pokey LaFarge & Cicada Rhythm", "Bearsville Theater", "Woodstock", "Bearsville Theater"),
  ]);
  assert.equal(merged.length, 4);
});

test("listings at one venue and start time merge on a shared title word", () => {
  const at = (name, extra) => ev(name, "Wayside Cider", "Andes", "Instagram @waysidecider", { time: "7:00 PM", ...extra });
  const merged = deduplicateEvents([
    at("Friday Music Night"),
    at("Music Night with DJ Nick Pardo", { source: "Chronogram" }),
  ]);
  assert.equal(merged.length, 1);
  assert.deepEqual(merged[0].sources.sort(), ["Chronogram", "Instagram @waysidecider"]);
});

test("one venue and time with nothing else in common stay separate", () => {
  const films = deduplicateEvents([
    ev("NAZA", "Rosendale Theatre", "Rosendale", "Rosendale Theatre", { time: "7:00 PM" }),
    ev("Wicker", "Rosendale Theatre", "Rosendale", "Rosendale Theatre", { time: "7:00 PM" }),
  ]);
  assert.equal(films.length, 2);
  const closed = deduplicateEvents([
    ev("Locals Night at Wayside Cider", "Wayside Cider", "Andes", "Instagram @waysidecider", { time: "5:00 PM" }),
    ev("Closed for the Holiday", "Wayside Cider", "Andes", "Instagram @waysidecider", { time: "5:00 PM" }),
  ]);
  assert.equal(closed.length, 2);
  // A time one copy leaves out, or a bare address for a venue, isn't enough to go on.
  const loose = deduplicateEvents([
    ev("Sunday Movie Night", "Wayside Cider", "Andes", "Instagram @waysidecider", { time: "5:00 PM" }),
    ev("Movie Night: A Charlie Brown Thanksgiving", "Wayside Cider", "Andes", "Chronogram"),
    ev("Movie Club", "12 Main St", "Andes", "HVNY", { time: "5:00 PM" }),
  ]);
  assert.equal(loose.length, 3);
});

test("copies linking one event page merge, and a stated town beats one the model placed", () => {
  const url = "https://www.catskillcenter.org/events/november-owl-watch-at-shawangunk-grasslands";
  const date = "2026-11-19";
  const newsletter = {
    name: "November Owl Watch", date, time: "3:30 PM", venue: "Shawangunk Grasslands", town: "Wallkill",
    description: "Look for short-eared owls during this outdoor watch.", url, source: "Catskill Crew",
  };
  // The organizer's listing gave no town; locate placed it from the model's knowledge (_state).
  const organizer = {
    name: "November Owl Watch at Shawangunk Grasslands", date, time: "3:30 PM",
    venue: "Shawangunk Grasslands National Wildlife Refuge", town: "Catskill", _state: "NY", url, source: "Catskill Center",
    description: "Join the Catskill Center's Finn Parnell for an owl watch at the Shawangunk Grasslands National Wildlife Refuge.",
  };
  for (const copies of [[newsletter, organizer], [organizer, newsletter]]) {
    const merged = deduplicateEvents(copies);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].town, "Wallkill");
    assert.equal(merged[0].name, "November Owl Watch at Shawangunk Grasslands");
    assert.match(merged[0].description, /Finn Parnell/);
    assert.deepEqual(merged[0].sources.sort(), ["Catskill Center", "Catskill Crew"]);
  }
});

test("events on one flyer's post stay separate", () => {
  const url = "https://www.instagram.com/p/DfzhLhgRfci/";
  const night = (name, time) => ev(name, "Avalon Lounge", "Catskill", "Instagram @theavalonlounge", { time, url });
  assert.equal(deduplicateEvents([night("Larry Legend", "7:00–8:00 PM"), night("Resavoir / Declan", "8:00 PM")]).length, 2);
  assert.equal(deduplicateEvents([night("Dream Palace", "8:00 PM"), night("Drag Karaoke with Loosi Corkscrew Boots", "8:00 PM")]).length, 2);
});

test("of two copies of one event, the one with more data leads", () => {
  const sparse = ev("Harvest Supper", "The Barn", "Andes", "Chronogram", { url: "https://a.example/supper", category: "other" });
  const full = ev("Harvest Supper", "The Barn", "Andes", "Andes Gazette", {
    time: "6:00 PM", description: "A long table of local food.", url: "https://b.example/supper", category: "food",
  });
  for (const copies of [[sparse, full], [full, sparse]]) {
    const [merged] = deduplicateEvents(copies);
    assert.equal(merged.url, "https://b.example/supper");
    assert.equal(merged.category, "food");
  }
});

test("copies linking one page written two ways merge", () => {
  const merged = deduplicateEvents([
    ev("Holiday Trivia", "Stissing Center", "Pine Plains", "Stissing Center", {
      time: "7:30 PM", url: "http://thestissingcenter.org/events-list/holiday-trivia-2026",
    }),
    ev("Holiday Trivia", "The Grace Note", "Pine Plains", "Instagram @stissingcenter", {
      time: "7:30 PM", url: "https://www.thestissingcenter.org/events-list/holiday-trivia-2026/",
    }),
  ]);
  assert.equal(merged.length, 1);
});

test("a venue written with Ltd or Limited is one venue", () => {
  const merged = deduplicateEvents([
    ev("The Last Waltz", "Time & Space Ltd", "Hudson", "Chronogram", { time: "7:00 PM" }),
    ev("The Last Waltz", "Time & Space Limited", "Hudson", "Instagram @tsl_hudson", { time: "7:00 PM" }),
  ]);
  assert.equal(merged.length, 1);
});

test("reworded titles of one event merge, by one account or at one venue", () => {
  const merged = deduplicateEvents([
    ev("Andes Holiday Parade and Tree Lighting", "Fire House", "Andes", "Instagram @theandeshotel", { time: "6:00 PM" }),
    ev("Parade & Tree Lighting", "The Andes Hotel", "Andes", "Instagram @theandeshotel"),
    ev("The Andes Hotel Tree Lighting & Main Street Parade", "The Andes Hotel", "Andes", "Instagram @greatwesterncatskills"),
    ev("Andes Christmas Parade", "The Andes Hotel", "Andes", "Instagram @theandeshotel", { time: "6:00 PM" }),
  ]);
  assert.equal(merged.length, 2);
  assert.ok(merged.some((e) => e.name === "Andes Christmas Parade"));
});

test("a title's words found in another stay apart when the town's or venue's name is what differs", () => {
  const walk = deduplicateEvents([
    ev("Winter Walk Hudson", "Warren Street", "Hudson", "HVNY"),
    ev("ARTLife717 Holiday Gift Show & Winter Walk Celebration", "717 Columbia Street, Hudson, NY", "Hudson", "AllEvents.in"),
  ]);
  assert.equal(walk.length, 2);
  const classes = deduplicateEvents([
    ev("Composition in the Field in Algonquin Park - Photography Class by Classpop!", "Algonquin Park", "Hudson", "AllEvents.in"),
    ev("Master Your Camera Controls - Algonquin Park - Photography Class by Classpop!", "Master Your Camera Controls/Algonquin Park", "Hudson", "AllEvents.in"),
  ]);
  assert.equal(classes.length, 2);
});
