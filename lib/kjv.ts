// The books of the King James Bible, as courses. Each book is one course with
// the slug "kjv-<book>": its chapters are the course's chapters, and each
// chapter is read in passages. The text is in kjv/text and the study material
// written for it (passage headings, summaries, questions, key terms and the
// leader's session plans) in kjv/study; scripts/import-kjv.ts brings both in.

export const KJV_PUBLISHER = "King James Version";
export const KJV_SOURCE = "the Holy Bible, King James Version";
export const KJV_LICENSE = "Public domain";

export type KjvBook = { name: string; group: string; blurb: string };

const B = (name: string, group: string, blurb: string): KjvBook => ({ name, group, blurb });

export const KJV_BOOKS: KjvBook[] = [
  B("Genesis", "Law", "Creation, the fall, the flood, and the family of Abraham, Isaac, Jacob and Joseph."),
  B("Exodus", "Law", "Israel's rescue from Egypt, the covenant at Sinai, and the tabernacle."),
  B("Leviticus", "Law", "Offerings, priesthood and holiness for a people living with God among them."),
  B("Numbers", "Law", "Israel's forty years in the wilderness between Sinai and the Jordan."),
  B("Deuteronomy", "Law", "Moses' last words to Israel on the edge of the promised land."),
  B("Joshua", "History", "Israel enters, takes and divides the land of Canaan."),
  B("Judges", "History", "A cycle of unfaithfulness, oppression and deliverance before Israel had a king."),
  B("Ruth", "History", "A Moabite widow's loyalty, a kinsman's kindness, and the line that leads to David."),
  B("1 Samuel", "History", "Samuel, Saul, and the rise of David."),
  B("2 Samuel", "History", "The reign of David: his triumphs, his sin and its cost."),
  B("1 Kings", "History", "Solomon, the temple, the divided kingdom, and Elijah."),
  B("2 Kings", "History", "Elisha, the fall of Israel to Assyria and of Judah to Babylon."),
  B("1 Chronicles", "History", "Israel's story retold from Adam to David, with an eye on worship."),
  B("2 Chronicles", "History", "Solomon and the kings of Judah, down to the exile and the call to return."),
  B("Ezra", "History", "The return from exile and the rebuilding of the temple."),
  B("Nehemiah", "History", "Jerusalem's wall rebuilt and its people renewed."),
  B("Esther", "History", "A Jewish queen in Persia and the deliverance of her people."),
  B("Job", "Wisdom", "A righteous man's suffering, his friends' answers, and God's reply."),
  B("Psalms", "Wisdom", "Israel's songs and prayers: praise, lament, trust and thanksgiving."),
  B("Proverbs", "Wisdom", "Sayings on wisdom, work, speech and the fear of the Lord."),
  B("Ecclesiastes", "Wisdom", "The Preacher's search for meaning under the sun."),
  B("Song of Solomon", "Wisdom", "A poem of love between a bride and her beloved."),
  B("Isaiah", "Major Prophets", "Judgment and comfort, and the promise of a coming servant and king."),
  B("Jeremiah", "Major Prophets", "A prophet's warnings to Judah before Jerusalem falls, and the promise of a new covenant."),
  B("Lamentations", "Major Prophets", "Five poems of grief over the ruin of Jerusalem."),
  B("Ezekiel", "Major Prophets", "Visions among the exiles of God's glory, judgment and restoration."),
  B("Daniel", "Major Prophets", "Faithfulness in Babylon, and visions of kingdoms to come."),
  B("Hosea", "Minor Prophets", "A prophet's marriage as a picture of God's love for unfaithful Israel."),
  B("Joel", "Minor Prophets", "A plague of locusts, the day of the Lord, and the promise of the Spirit."),
  B("Amos", "Minor Prophets", "A herdsman's call for justice in a prosperous, careless nation."),
  B("Obadiah", "Minor Prophets", "Judgment on Edom for its pride against its brother."),
  B("Jonah", "Minor Prophets", "A reluctant prophet, a great fish, and God's mercy on Nineveh."),
  B("Micah", "Minor Prophets", "Judgment on corrupt leaders and hope from Bethlehem."),
  B("Nahum", "Minor Prophets", "The fall of Nineveh foretold."),
  B("Habakkuk", "Minor Prophets", "A prophet questions God and learns to live by faith."),
  B("Zephaniah", "Minor Prophets", "The day of the Lord, and joy for a humbled remnant."),
  B("Haggai", "Minor Prophets", "A call to finish rebuilding the temple."),
  B("Zechariah", "Minor Prophets", "Visions and promises for the returned exiles and a coming king."),
  B("Malachi", "Minor Prophets", "God's last word to a weary people before the long silence."),
  B("Matthew", "Gospels", "Jesus the promised king: his teaching, death and resurrection."),
  B("Mark", "Gospels", "A fast-moving account of Jesus the servant, from the Jordan to the empty tomb."),
  B("Luke", "Gospels", "An ordered account of Jesus, the Saviour who seeks the lost."),
  B("John", "Gospels", "Signs and sayings written that readers might believe Jesus is the Christ."),
  B("Acts", "Acts", "The gospel carried from Jerusalem to Rome by the apostles."),
  B("Romans", "Paul's Letters", "Paul's fullest account of the gospel and the life it produces."),
  B("1 Corinthians", "Paul's Letters", "Answers for a divided church on wisdom, worship, love and resurrection."),
  B("2 Corinthians", "Paul's Letters", "Paul's defence of his ministry: strength in weakness."),
  B("Galatians", "Paul's Letters", "Freedom in Christ against a return to the law."),
  B("Ephesians", "Paul's Letters", "The church as one body in Christ, and how it should walk."),
  B("Philippians", "Paul's Letters", "A letter of joy from prison: the mind of Christ, and contentment in every state."),
  B("Colossians", "Paul's Letters", "The supremacy of Christ over every rival teaching."),
  B("1 Thessalonians", "Paul's Letters", "Encouragement for a young church, and hope in the Lord's coming."),
  B("2 Thessalonians", "Paul's Letters", "Steadiness and work while waiting for the Lord's coming."),
  B("1 Timothy", "Paul's Letters", "Instructions to a young pastor on doctrine, worship and leaders."),
  B("2 Timothy", "Paul's Letters", "Paul's last letter: guard the gospel and endure."),
  B("Titus", "Paul's Letters", "Setting churches in order and teaching good works."),
  B("Philemon", "Paul's Letters", "An appeal to receive a runaway servant as a brother."),
  B("Hebrews", "General Letters", "Christ as greater than angels, Moses and the priesthood."),
  B("James", "General Letters", "Faith that shows itself in works, speech and patience."),
  B("1 Peter", "General Letters", "Hope and holy living for believers who suffer."),
  B("2 Peter", "General Letters", "A warning against false teachers and scoffers."),
  B("1 John", "General Letters", "Tests of true fellowship: light, love and truth."),
  B("2 John", "General Letters", "A short letter on walking in truth and love."),
  B("3 John", "General Letters", "A short letter on hospitality and faithful workers."),
  B("Jude", "General Letters", "A call to contend for the faith."),
  B("Revelation", "Revelation", "John's vision of Christ, the churches, judgment and a new heaven and earth."),
];

export const kjvSlug = (name: string) => `kjv-${name.toLowerCase().replace(/\s+/g, "-")}`;
export const isKjv = (slug: string) => slug.startsWith("kjv-");
export const kjvBook = (slug: string) => KJV_BOOKS.find((b) => kjvSlug(b.name) === slug);
// "Ruth (KJV)" back to "Ruth".
export const bookName = (title: string) => title.replace(/\s*\(KJV\)$/, "");
