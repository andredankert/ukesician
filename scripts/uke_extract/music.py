from __future__ import annotations

import re
import unicodedata

# Common high-G ukulele shapes (G C E A).
FRETS: dict[str, list[int]] = {
    "C": [0, 0, 0, 3],
    "C7": [0, 0, 0, 1],
    "Cm": [0, 3, 3, 3],
    "D": [2, 2, 2, 0],
    "D7": [2, 0, 2, 0],
    "Dm": [2, 2, 1, 0],
    "E": [1, 4, 0, 2],
    "E7": [1, 2, 0, 2],
    "Em": [0, 4, 3, 2],
    "F": [2, 0, 1, 0],
    "F7": [2, 3, 1, 3],
    "Fm": [1, 0, 1, 3],
    "G": [0, 2, 3, 2],
    "G7": [0, 2, 1, 2],
    "Gm": [0, 2, 3, 1],
    "A": [2, 1, 0, 0],
    "A7": [0, 1, 0, 0],
    "Am": [2, 0, 0, 0],
    "Am7": [0, 0, 0, 0],
    "B": [4, 3, 2, 2],
    "B7": [2, 3, 2, 2],
    "Bm": [4, 2, 2, 2],
    "Bb": [3, 2, 1, 1],
    "Bb7": [1, 2, 1, 1],
}


def frets_for(label: str) -> list[int]:
    if label in FRETS:
        return list(FRETS[label])
    # try without quality variants
    base = re.sub(r"[0-9].*$", "", label)
    if base in FRETS:
        return list(FRETS[base])
    # default open C-ish placeholder
    return [0, 0, 0, 3]


def norm_token(token: str) -> str:
    t = unicodedata.normalize("NFKD", token)
    t = "".join(c for c in t if not unicodedata.combining(c))
    t = t.lower().replace("'", "'").replace("'", "'").replace("'", "'")
    t = t.replace("'til", "til").replace("holdin'", "holding").replace("holdin", "holding")
    t = re.sub(r"[^a-z0-9']+", "", t)
    return t


ALIASES: dict[str, set[str]] = {
    "loving": {"love", "loving"},
    "hurt": {"hurt", "heart", "had", "heard"},
    "know": {"know", "need", "do", "no"},
    "you": {"you", "youre", "your", "ya"},
    "youre": {"youre", "you", "your"},
    "it": {"it", "is"},
    "can": {"can", "cant"},
    "get": {"get", "gets", "got"},
    "gets": {"gets", "get"},
    "hard": {"hard", "heart", "hurt"},
    "sometimes": {"sometimes", "sometime"},
    "its": {"its", "it", "is"},
    "only": {"only", "on"},
    "thing": {"thing", "things"},
    "that": {"that", "the"},
    "makes": {"makes", "make", "takes"},
    "us": {"us", "me"},
    "feel": {"feel", "fee"},
    "alive": {"alive", "live"},
    "we": {"we", "where"},
    "keep": {"keep", "kept"},
    "photograph": {"photograph", "photographs"},
    "made": {"made", "make", "meet", "met"},
    "memories": {"memories", "memory"},
    "ourselves": {"ourselves", "ourself"},
    "where": {"where", "were"},
    "eyes": {"eyes", "eye"},
    "never": {"never", "ever"},
    "closing": {"closing", "closen", "close"},
    "hearts": {"hearts", "heart"},
    "broken": {"broken", "broke"},
    "times": {"times", "time"},
    "forever": {"forever", "for"},
    "frozen": {"frozen", "froze"},
    "still": {"still", "steal"},
    "so": {"so", "show"},
    "ripped": {"ripped", "red", "rip"},
    "jeans": {"jeans", "jean"},
    "holding": {"holding", "holdin", "hold"},
    "closer": {"closer", "close", "closes"},
    "til": {"til", "until", "till", "to"},
    "our": {"our", "her", "are"},
    "meet": {"meet", "mean", "me"},
    "wont": {"wont", "want"},
    "ever": {"ever", "never"},
    "alone": {"alone", "along"},
    "wait": {"wait", "weight"},
    "come": {"come", "came"},
    "home": {"home", "hone"},
    "heal": {"heal", "heel", "real"},
    "mend": {"mend", "bend", "men"},
    "your": {"your", "you", "the"},
    "soul": {"soul", "sole", "so"},
    "swear": {"swear", "square"},
    "will": {"will", "well", "be"},
    "easier": {"easier", "easy"},
    "remember": {"remember", "remembers"},
    "every": {"every", "ever"},
    "piece": {"piece", "peace", "pieces"},
    "ya": {"ya", "you", "love", "yah"},
    "take": {"take", "takes", "took"},
    "with": {"with", "when"},
    "die": {"die", "down", "dye"},
    "well": {"well", "will"},
    "thats": {"thats", "that"},
    "okay": {"okay", "ok"},
    "baby": {"baby", "babe"},
    "words": {"words", "word", "was"},
    "bleed": {"bleed", "bled", "clean", "please"},
    "inside": {"inside", "in"},
    "these": {"these", "this"},
    "pages": {"pages", "page"},
    "just": {"just"},
    "hold": {"hold", "holds", "want"},
    "me": {"me", "my"},
    "and": {"and", "an"},
    "i": {"i", "eye"},
    "let": {"let", "lets"},
    "go": {"go", "goes"},
    "oh": {"oh", "o", "so"},
    "fit": {"fit", "fits"},
    "necklace": {"necklace", "neck"},
    "got": {"got", "get"},
    "when": {"when", "whenever"},
    "were": {"were", "where", "was"},
    "sixteen": {"sixteen", "16", "6"},
    "next": {"next", "neck"},
    "to": {"to", "too", "two"},
    "heartbeat": {"heartbeat", "heart", "beat", "be"},
    "should": {"should", "shall"},
    "be": {"be", "bee"},
    "deep": {"deep", "keep"},
    "within": {"within", "with"},
    "im": {"im", "i", "am"},
    "away": {"away", "way", "in"},
    "how": {"how", "the", "who"},
    "kissed": {"kissed", "kiss", "cast", "catch"},
    "under": {"under", "in"},
    "lamppost": {"lamppost", "lamp", "post", "lamb"},
    "back": {"back", "by"},
    "on": {"on", "in"},
    "sixth": {"sixth", "six", "6", "3"},
    "street": {"street", "here"},
    "hearing": {"hearing", "here", "hear"},
    "whisper": {"whisper", "whispers"},
    "through": {"through", "thru"},
    "phone": {"phone", "fone", "before"},
    "but": {"but"},
    "if": {"if"},
    "for": {"for"},
    "a": {"a", "and"},
    "of": {"of"},
    "the": {"the", "that"},
    "in": {"in", "and"},
}


def token_score(a: str, b: str) -> float:
    if not a or not b:
        return -2.0
    if a == b:
        return 4.0
    if b in ALIASES.get(a, set()) or a in ALIASES.get(b, set()):
        return 2.8
    if len(a) >= 3 and len(b) >= 3 and (a.startswith(b) or b.startswith(a)):
        return 1.8
    if abs(len(a) - len(b)) > 3:
        return -1.8
    shared = len(set(a) & set(b))
    if shared >= 3 and shared / max(len(a), len(b)) > 0.55:
        return 0.9
    return -1.4
