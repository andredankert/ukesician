from __future__ import annotations

from ..chart import ChartChord


def chord(label: str, phrase: str, section: str) -> ChartChord:
    words = [w for w in phrase.split() if w]
    return ChartChord(label, words, section)


def pad(label: str, section: str) -> ChartChord:
    return ChartChord(label, [], section)


def build_photograph_chart() -> list[ChartChord]:
    """Curated MunsonCovers Photograph (C) chord-over-word chart."""
    chart: list[ChartChord] = []
    for label in ["C", "C", "Am", "Am", "C", "C", "F", "F"]:
        chart.append(pad(label, "intro"))

    chart += [
        chord("C", "Loving can hurt", "verse1"),
        chord("C", "Loving can hurt", "verse1"),
        chord("Am", "sometimes", "verse1"),
        chord("Am", "But it's the", "verse1"),
        chord("G", "only thing", "verse1"),
        chord("G", "that I know", "verse1"),
        chord("F", "When it", "verse1"),
        chord("F", "gets", "verse1"),
        chord("C", "Hard", "verse1"),
        chord("C", "You know it can get hard", "verse1"),
        chord("Am", "sometimes", "verse1"),
        chord("Am", "It is the", "verse1"),
        chord("G", "only thing", "verse1"),
        chord("G", "that makes us", "verse1"),
        chord("F", "feel", "verse1"),
        chord("F", "alive", "verse1"),
    ]
    chart += [
        chord("Am", "We keep this love in a", "pre1"),
        chord("F", "photograph", "pre1"),
        chord("C", "We made these memories for", "pre1"),
        chord("G", "ourselves", "pre1"),
        chord("Am", "Where our eyes are never closing", "pre1"),
        chord("F", "Hearts are never broken", "pre1"),
        chord("C", "And times are forever frozen", "pre1"),
        chord("G", "still", "pre1"),
    ]
    chart += [
        chord("C", "So you can keep me", "chorus1"),
        chord("C", "inside the pocket of your", "chorus1"),
        chord("G", "ripped jeans", "chorus1"),
        chord("G", "Holdin' me closer 'til our", "chorus1"),
        chord("Am", "eyes meet", "chorus1"),
        chord("Am", "You won't ever be", "chorus1"),
        chord("F", "alone", "chorus1"),
        chord("F", "Wait for me to", "chorus1"),
        chord("C", "come", "chorus1"),
        chord("C", "home", "chorus1"),
    ]
    chart += [
        chord("C", "Loving can heal", "verse2"),
        chord("C", "Loving can mend", "verse2"),
        chord("Am", "your soul", "verse2"),
        chord("Am", "And it's the", "verse2"),
        chord("G", "only thing", "verse2"),
        chord("G", "that I know", "verse2"),
        chord("F", "I swear it will get", "verse2"),
        chord("F", "easier", "verse2"),
        chord("C", "Remember that with every", "verse2"),
        chord("C", "piece of ya", "verse2"),
        chord("Am", "And it's the", "verse2"),
        chord("Am", "only thing", "verse2"),
        chord("G", "we take with us", "verse2"),
        chord("G", "when we", "verse2"),
        chord("F", "die", "verse2"),
        pad("F", "verse2"),
    ]
    chart += [
        chord("Am", "We keep this love in a", "pre2"),
        chord("F", "photograph", "pre2"),
        chord("C", "We made these memories for", "pre2"),
        chord("G", "ourselves", "pre2"),
        chord("Am", "Where our eyes are never closing", "pre2"),
        chord("F", "Hearts are never broken", "pre2"),
        chord("C", "And times are forever frozen", "pre2"),
        chord("G", "still", "pre2"),
    ]
    chart += [
        chord("C", "So you can keep me", "chorus2"),
        chord("C", "inside the pocket of your", "chorus2"),
        chord("G", "ripped jeans", "chorus2"),
        chord("G", "Holdin' me closer 'til our", "chorus2"),
        chord("Am", "eyes meet", "chorus2"),
        chord("Am", "You won't ever be", "chorus2"),
        chord("F", "alone", "chorus2"),
        pad("F", "chorus2"),
    ]
    chart += [
        chord("C", "And if you hurt me", "bridge"),
        chord("C", "well that's okay baby", "bridge"),
        chord("G", "Only words bleed", "bridge"),
        chord("G", "inside these", "bridge"),
        chord("Am", "pages you just hold me", "bridge"),
        chord("Am", "And I won't", "bridge"),
        chord("F", "ever let you", "bridge"),
        chord("F", "go", "bridge"),
        chord("Am", "Wait for me to", "bridge"),
        chord("F", "come home", "bridge"),
        chord("C", "Wait for me to", "bridge"),
        chord("G", "come home", "bridge"),
        chord("C", "Wait for me to", "bridge"),
        chord("G", "come home", "bridge"),
    ]
    chart += [
        chord("C", "Oh you can fit me", "chorus3"),
        chord("C", "inside the necklace you got", "chorus3"),
        chord("G", "when you were sixteen", "chorus3"),
        chord("G", "Next to your heartbeat", "chorus3"),
        chord("Am", "where I should be", "chorus3"),
        chord("Am", "Keep it deep within", "chorus3"),
        chord("F", "your soul", "chorus3"),
        pad("F", "chorus3"),
        chord("C", "And if you hurt me", "chorus3"),
        chord("C", "well that's okay baby", "chorus3"),
        chord("G", "Only words bleed", "chorus3"),
        chord("G", "inside these pages", "chorus3"),
        chord("Am", "you just hold me", "chorus3"),
        chord("Am", "I won't ever let you go", "chorus3"),
        pad("F", "chorus3"),
        chord("F", "When I'm away I will", "chorus3"),
        chord("C", "remember how you kissed me", "chorus3"),
        chord("C", "under the lamppost", "chorus3"),
        chord("G", "Back on Sixth Street", "chorus3"),
        chord("G", "hearing you whisper", "chorus3"),
        chord("Am", "through the phone", "chorus3"),
        chord("Am", "Wait for me to", "chorus3"),
        chord("F", "come home", "chorus3"),
    ]
    chart += [
        chord("C", "Wait for me to", "outro"),
        chord("G", "come home", "outro"),
        pad("Am", "outro"),
        pad("F", "outro"),
        pad("C", "outro"),
    ]
    return chart


# Tuned section windows for this lesson audio
PHOTOGRAPH_WINDOWS: dict[str, tuple[float, float]] = {
    "verse1": (16.8, 52.2),
    "pre1": (51.5, 68.0),
    "chorus1": (66.5, 87.5),
    "verse2": (86.5, 121.5),
    "pre2": (120.5, 137.5),
    "chorus2": (136.0, 154.5),
    "bridge": (153.0, 201.0),
    "chorus3": (199.5, 237.0),
    "outro": (233.0, 241.0),
}

PHOTOGRAPH_URL = "https://www.youtube.com/watch?v=1IKkHFTvc_E"
