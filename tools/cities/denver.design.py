"""Denver: a test city. Map, climate and a population curve only: no research has been done.

It exists to prove the pipeline on a second, different place (a mile-high inland city with no
hurricanes). Its 1880s boom (107,000 people by 1890, before electric streetcars) is what the
crowding rule in the engine was written for. To make it a real city, follow .claude/skills/add-city/SKILL.md from step 3:
research files first, then `python3 tools/curate.py denver --draft` (it will not overwrite this file:
move BENCH, START and SOURCES aside, delete it, draft, and put them back).
"""

# City and County of Denver, U.S. decennial census (as tabulated on Wikipedia's Denver page,
# read 2026-12-15), and the 2025 Census estimate. The first point is the game's opening, not a
# count. Denver County is only the middle of this 64-mile map: a researched pack should slide to
# the metro figure as Houston's does.
BENCH = dict(
    points=[[1858.87, 20], [1860, 4749], [1870, 4759], [1880, 35629], [1890, 106713], [1900, 133859], [1910, 213381], [1920, 256491], [1930, 287861],
            [1940, 322412], [1950, 415765], [1960, 493887], [1970, 514678], [1980, 492686], [1990, 467610], [2000, 554636], [2010, 600158], [2020, 715522], [2025, 740613]],
    note="Yardstick population: the census count for the City and County of Denver, which is only the middle of this map. A test curve: no metro series has been researched yet.",
)
START = dict(funds=6000, pop=20,
             text="November 1858. A party of town promoters has staked a claim where Cherry Creek meets the South Platte, on the strength of a little gold found upstream. This city is a test: its map, weather and population curve are real, but its projects, decisions and businesses have not been researched yet.")
SOURCES = [
    dict(what="Population by census", name="U.S. Census Bureau decennial counts for the City and County of Denver, as tabulated on Wikipedia's Denver article", url="https://en.wikipedia.org/wiki/Denver#Demographics", licence="Public domain figures"),
]
