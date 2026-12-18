"""Los Angeles: the game's decisions about the researched facts.

The research files (research/losangeles_*.json) hold the sourced history. This file says which
of it is playable and how much it matters. These numbers are design, not history.

    python3 tools/curate.py losangeles
    python3 tools/build_city.py losangeles --offline
    node tools/check_city.mjs losangeles
    node tools/sim_check.mjs losangeles

Approximate by design: the years the city got several technologies, the seed points before
1850, the share of each work the city carried, and hand-set years for works that opened in
stages (freeways above all).
"""

# ------------------------------------------------------------------ the yardstick
# Los Angeles County to 1880 (it then still held what is now Orange County), Los Angeles plus
# Orange County from 1890. Both halves of the second are on this map, give or take its edges.
BENCH = dict(
    seed=[[1781.7, 44], [1790, 141], [1800, 315], [1810, 365], [1820, 650], [1836, 2230], [1844, 2500]],
    early="county_population", late="metro_population", blend=(1880, 1890),
    note="Yardstick population: head counts of the pueblo and its district to 1844, Los Angeles County's census count from 1850 to 1880 (it then included today's Orange County), and Los Angeles plus Orange County from 1890. The map is a 64-mile square: the Antelope Valley and the far south of Orange County fall outside it, and Simi Valley and Chino fall inside.",
)
GOAL = ("Real Los Angeles's best moment against the rest of the country was {peak_year}, when income per person in the two counties stood at {peak_pct}% of the national figure "
        "(the record used here starts that year). The yardstick ends at {late_pop:,} people in {late_year}. Reach both and you have matched it. Pass them and you have built a Los Angeles that never was.")
START = dict(funds=3000, pop=44,
             text="September 1781. Eleven families from Sonora and Sinaloa, forty-four people, have walked in from Mission San Gabriel to plant a farming town beside the Porciúncula River, to feed soldiers who keep running short. There is a river, a plaza still to be laid out, and four square leagues of land.")

# ------------------------------------------------------------------ projects
# sector: compass slice seen from the plaza, in map degrees (east 0, south 90, west 180, north 270).
# local_share: the part of the recorded cost the city and county themselves carried (design).
# cost_ipc: where no cost was recorded, a game estimate in multiples of national income per head.
RAIL = dict(techs=["railroad"])
FW = dict(techs=["freeways"])


def private(year, site, sprite, boost, short, months=24, needs=None, **kw):
    """Private money: it arrives by itself when the city is ready for it."""
    nd = dict(year=int(year - months / 12))
    nd.update(needs or {})
    return dict(year=year, auto=True, months=months, site=site, sprite=sprite, boost=boost, short=short, needs=nd, **kw)


def town(year, lat, lon, name, why):
    """One of the other towns of the plain. It arrives by itself and is a centre people can live around and work in."""
    return dict(year=year, auto=True, months=12, name=f"{name} town centre", short=name, kind="institution", why=why, site=[lat, lon], sprite="hall",
                boost=0, needs=dict(year=year - 1), gives=dict(amenity=0.1), sources=[], sprite_opts=dict(color="#c9a57c"))


# Written for the game, not researched: Los Angeles was never one town with suburbs. The founding years are from general knowledge.
TOWNS = {
    "town_anaheim": town(1858, 33.8353, -117.9145, "Anaheim", "German vintners from San Francisco plant a colony beside the Santa Ana River."),
    "town_compton": town(1868, 33.8958, -118.2201, "Compton", "A farming colony on the road to the harbor."),
    "town_santa_ana": town(1870, 33.7455, -117.8677, "Santa Ana", "The town that will become the seat of Orange County."),
    "town_orange": town(1872, 33.7879, -117.8531, "Orange", "A townsite around a plaza of its own."),
    "town_san_fernando": town(1875, 34.2819, -118.4390, "San Fernando", "The railroad's town at the head of the Valley."),
    "town_pasadena": town(1875, 34.1478, -118.1445, "Pasadena", "The Indiana Colony buys orange land under the mountains."),
    "town_santa_monica": town(1876, 34.0195, -118.4912, "Santa Monica", "Lots on the bluff, sold the summer the railroad to the sea opens."),
    "town_pomona": town(1876, 34.0553, -117.7500, "Pomona", "A railroad and water company town at the county's eastern edge."),
    "town_glendale": town(1887, 34.1425, -118.2551, "Glendale", "A boom town across the river."),
    "town_burbank": town(1887, 34.1808, -118.3090, "Burbank", "A townsite laid out in the boom of the eighties."),
    "town_whittier": town(1888, 33.9792, -118.0328, "Whittier", "A Quaker colony in the Puente Hills."),
    "town_long_beach": town(1889, 33.7690, -118.1910, "Long Beach", "A seaside resort that will become a city of its own."),
    "town_fullerton": town(1888, 33.8704, -117.9242, "Fullerton", "A Santa Fe town among the orange groves."),
    "town_alhambra": town(1886, 34.0953, -118.1270, "Alhambra", "A subdivision with piped water in the San Gabriel Valley."),
    "town_inglewood": town(1888, 33.9617, -118.3531, "Inglewood", "A town laid out on the old Centinela rancho."),
    "town_redondo": town(1890, 33.8492, -118.3884, "Redondo Beach", "A wharf and a resort hotel on the south bay."),
    "town_covina": town(1890, 34.0900, -117.8903, "Covina", "Citrus country in the east San Gabriel Valley."),
    "town_newport": town(1906, 33.6189, -117.9289, "Newport Beach", "The harbor resort at the end of the electric line."),
    "town_van_nuys": town(1911, 34.1867, -118.4490, "Van Nuys", "The Valley's new town, sold as the aqueduct nears."),
    "town_canoga_park": town(1912, 34.2011, -118.5981, "Canoga Park", "Owensmouth, the western town of the Valley."),
}

P = {
    **TOWNS,
    # water
    "zanja_madre": dict(year=1782, months=8, site=[34.0686, -118.2333], sprite="reservoir", cost_ipc=2, boost=0.004, short="Zanja Madre"),
    "los_angeles_aqueduct": dict(year=1913, months=60, site=[34.3243, -118.4975], sprite="reservoir", local_share=0.25, boost=0.012, needs=dict(flags=["owens_water"], year=1907), gives=dict(flags=["aqueduct"], amenity=0), short="Owens aqueduct"),
    "mulholland_dam": dict(year=1924, months=24, site=[34.1181, -118.3311], sprite="dam", cost_ipc=2000, boost=0.001, needs=dict(projects=["los_angeles_aqueduct"]), short="Mulholland Dam"),
    "colorado_river_aqueduct": dict(year=1941, months=96, site=[34.1180, -117.7700], sprite="reservoir", local_share=0.2, boost=0.006, needs=dict(flags=["colorado"]), gives=dict(flags=["colorado_water"]), short="Colorado aqueduct"),
    "hyperion_treatment_plant": dict(year=1950, months=36, site=[33.925, -118.4297], sprite="reservoir", cost_ipc=6000, local_share=0.5, boost=0.001, needs=dict(techs=["sewers"]), gives=dict(amenity=0, nuisance=0.2), short="Hyperion"),
    "second_los_angeles_aqueduct": dict(year=1970, months=60, site=[34.3200, -118.4950], sprite="reservoir", local_share=0.5, boost=0.001, needs=dict(projects=["los_angeles_aqueduct"]), short="Second aqueduct"),
    "state_water_project_arrival": dict(year=1973, months=96, site=[34.3080, -118.4850], sprite="reservoir", local_share=0.3, boost=0.004, needs=dict(projects=["colorado_river_aqueduct"]), short="State Water Project"),
    # railroads
    "la_san_pedro_railroad": dict(year=1869, months=18, rail=["S"], cost_ipc=600, local_share=0.3, boost=0.008, needs=RAIL, short="San Pedro railroad"),
    "los_angeles_independence_railroad": dict(year=1875, months=12, rail=["SW"], site=[34.0130, -118.4945], sprite="station", overlay=True, cost_ipc=500, local_share=0.02, boost=0.002, needs=RAIL, short="Santa Monica line"),
    "southern_pacific_1876": dict(year=1876, months=30, rail=["N", "NW"], cost_ipc=4000, local_share=0.1, boost=0.012, needs=RAIL, short="Southern Pacific"),
    "santa_fe_california_southern": dict(year=1886, months=24, rail=["E", "SE"], cost_ipc=4000, local_share=0.01, boost=0.012, needs=RAIL, short="Santa Fe"),
    "salt_lake_route": dict(year=1905, months=24, rail=["NE", "E"], cost_ipc=3000, local_share=0.006, boost=0.002, needs=RAIL, short="Salt Lake Route"),
    "union_station": dict(year=1939, months=36, site=[34.0552, -118.2353], sprite="station", overlay=True, local_share=0.1, boost=0.001, needs=dict(techs=["railroad"], flags=["union_station"]), short="Union Station"),
    "metrolink": dict(year=1992, months=24, rail=["N", "NW", "E", "SE"], local_share=0.6, boost=0.002, needs=RAIL, short="Metrolink"),
    "alameda_corridor": dict(year=2002, months=60, rail=["S"], local_share=0.3, boost=0.002, needs=dict(projects=["la_san_pedro_railroad"]), short="Alameda Corridor"),
    # private streetcars and incline
    "spring_sixth_street_horsecar": private(1874, [34.0505, -118.2485], "station", 0.001, "Spring St horsecar", months=12, needs=dict(techs=["horsecar"]), gives=dict(amenity=0)),
    "angels_flight": private(1902, [34.0513, -118.2502], "monument", 0.0002, "Angels Flight", months=12, overlay=True),
    "los_angeles_railway": private(1896, [34.0455, -118.2510], "station", 0.002, "Yellow Cars", needs=dict(techs=["electric_streetcar"]), overlay=True, gives=dict(amenity=0)),
    "pacific_electric": private(1903, [34.0445, -118.2497], "station", 0.006, "Red Cars", needs=dict(techs=["electric_streetcar"]), overlay=True, gives=dict(amenity=0)),
    "hollywood_subway": private(1925, [34.0499, -118.2510], "station", 0.0005, "Subway Terminal", needs=dict(projects=["pacific_electric"]), overlay=True),
    # harbor and port
    "san_pedro_breakwater": dict(year=1911, months=144, site=[33.7086, -118.2516], sprite="port", on_water=True, local_share=0.05, boost=0.006, needs=dict(year=1897, pop=60000), gives=dict(flags=["deepwater"], amenity=0), short="Breakwater"),
    "port_of_los_angeles": dict(year=1912, months=24, site=[33.7300, -118.2625], sprite="port", cost_ipc=12000, local_share=0.5, boost=0.012, needs=dict(flags=["harbor_city"]), gives=dict(flags=["municipal_port"], amenity=0, nuisance=0.2), short="Port of Los Angeles"),
    "port_of_long_beach": private(1912, [33.7550, -118.2150], "port", 0.003, "Port of Long Beach", months=36, gives=dict(amenity=0, nuisance=0.2)),
    "vincent_thomas_bridge": dict(year=1963, months=36, routes=["CA 47"], site=[33.7494, -118.2717], sprite="bridge", on_water=True, sprite_opts=dict(color="#4f8a6b"), local_share=0.2, boost=0.0005, needs=FW, short="Vincent Thomas"),
    "long_beach_middle_harbor": dict(year=2021, months=96, site=[33.7560, -118.2180], sprite="containers", local_share=0.4, boost=0.001, needs=dict(techs=["containers"], projects=["port_of_long_beach"]), gives=dict(amenity=0, nuisance=0.15), short="Middle Harbor"),
    "long_beach_international_gateway": dict(year=2020, months=84, site=[33.7649, -118.2213], sprite="bridge", on_water=True, local_share=0.15, boost=0.0005, needs=dict(projects=["port_of_long_beach"], year=2005), short="Gateway Bridge"),
    # floods
    "devils_gate_dam": dict(year=1920, months=24, streams=["Arroyo Seco"], site=[34.1853, -118.1758], sprite="dam", cost_ipc=3000, local_share=0.3, boost=0.0005, needs=dict(flags=["county_flood"]), gives=dict(flood_cap=0.4), short="Devil's Gate Dam"),
    "la_county_flood_control_district": dict(year=1926, months=72, streams=["Big Tujunga River", "San Gabriel River"], cost_ipc=20000, local_share=0.2, boost=0.001, needs=dict(flags=["county_flood"]), gives=dict(flood_cap=0.6), short="County flood works"),
    "hansen_dam": dict(year=1940, months=24, site=[34.2605, -118.3856], sprite="dam", local_share=0.1, boost=0.0005, needs=dict(techs=["flood_control"]), gives=dict(flood_cap=0.6), short="Hansen Dam"),
    "sepulveda_dam": dict(year=1941, months=24, site=[34.1671, -118.4732], sprite="dam", local_share=0.1, boost=0.0005, needs=dict(techs=["flood_control"]), gives=dict(flood_cap=0.6), short="Sepulveda Dam"),
    "whittier_narrows_dam": dict(year=1957, months=48, site=[34.0200, -118.0828], sprite="dam", cost_ipc=12000, local_share=0.1, boost=0.0005, needs=dict(techs=["flood_control"]), gives=dict(flood_cap=0.6), short="Whittier Narrows"),
    "la_river_channelization": dict(year=1958, months=216, streams=["Los Angeles River"], cost_ipc=60000, local_share=0.15, boost=0.001, needs=dict(techs=["flood_control"], flags=["channelize"]), gives=dict(flood_cap=2.0, amenity=0), short="Concrete river"),
    "olmsted_river_parks": dict(year=None, name="Olmsted-Bartholomew parks along the rivers", kind="landmark", why="The 1930 plan for a regional park system would have bought the flood plains and left them green instead of walling the rivers in concrete.", site=[34.0850, -118.2280], sprite="park", cost_ipc=30000, local_share=0.3, boost=0, months=120, needs=dict(flags=["olmsted"]), gives=dict(amenity=1.2, flood_cap=1.6), alt=True, short="River parks"),
    # airports
    "long_beach_airport": dict(year=1924, months=12, site=[33.8178, -118.1517], sprite="airport", cost_ipc=900, boost=0.0005, needs=dict(techs=["automobile"]), gives=dict(amenity=0, nuisance=0.15), short="Daugherty Field"),
    "lax_mines_field": dict(year=1929, months=18, site=[33.9425, -118.4081], sprite="airport", cost_ipc=2500, boost=0.006, needs=dict(techs=["airport"]), gives=dict(amenity=0, nuisance=0.25), short="Mines Field (LAX)"),
    "van_nuys_airport": private(1929, [34.2097, -118.4900], "airport", 0.0005, "Van Nuys Airport", months=12, needs=dict(techs=["automobile"]), gives=dict(amenity=0, nuisance=0.1)),
    "burbank_airport": private(1930, [34.2006, -118.3586], "airport", 0.001, "Burbank Airport", months=12, needs=dict(techs=["airport"]), gives=dict(amenity=0, nuisance=0.15)),
    # freeways, on their OpenStreetMap alignments
    "arroyo_seco_parkway": dict(year=1940, months=36, routes=["CA 110", "US 66 Hist"], sector=[250, 330], local_share=0.3, boost=0.002, needs=dict(techs=["highways"]), short="Arroyo Seco Parkway"),
    "cahuenga_pass_hollywood_freeway": dict(year=1954, months=72, routes=["US 101", "CA 170"], sector=[180, 265], within=[0, 24], boost=0.003, needs=FW, short="Hollywood Freeway"),
    "four_level_interchange": dict(year=1953, months=48, routes=["US 101"], within=[0, 3], site=[34.0625, -118.2486], sprite="bridge", overlay=True, local_share=0.3, boost=0.0005, needs=FW, short="The Stack"),
    "harbor_freeway": dict(year=1958, months=96, routes=["I 110", "CA 110"], sector=[60, 200], local_share=0.2, boost=0.003, needs=FW, short="Harbor Freeway"),
    "santa_ana_freeway": dict(year=1954, months=84, routes=["I 5", "US 101"], sector=[10, 80], boost=0.005, needs=FW, short="Santa Ana Freeway"),
    "san_bernardino_freeway": dict(year=1954, months=84, routes=["I 10"], sector=[300, 45], boost=0.004, needs=FW, short="San Bernardino Fwy"),
    "long_beach_freeway": dict(year=1958, months=60, routes=["I 710"], boost=0.002, needs=FW, short="Long Beach Freeway"),
    "golden_state_freeway": dict(year=1963, months=84, routes=["I 5", "I 5 Truck"], sector=[180, 335], boost=0.004, needs=FW, short="Golden State Fwy"),
    "ventura_freeway": dict(year=1961, months=60, routes=["US 101"], sector=[150, 250], within=[14, 70], boost=0.004, needs=FW, short="Ventura Freeway"),
    "san_diego_freeway": dict(year=1964, months=96, routes=["I 405"], boost=0.006, needs=FW, short="San Diego Freeway"),
    "santa_monica_freeway": dict(year=1965, months=48, routes=["I 10"], sector=[100, 200], boost=0.004, needs=FW, short="Santa Monica Fwy"),
    "glendale_freeway": dict(year=1962, months=48, routes=["CA 2"], sector=[200, 310], boost=0.001, needs=FW, short="Glendale Freeway"),
    "artesia_riverside_freeway": dict(year=1968, months=96, routes=["CA 91"], boost=0.003, needs=FW, short="Artesia Freeway"),
    "san_gabriel_river_freeway": dict(year=1968, months=72, routes=["I 605"], boost=0.002, needs=FW, short="605 Freeway"),
    "pomona_freeway": dict(year=1969, months=60, routes=["CA 60"], boost=0.003, needs=FW, short="Pomona Freeway"),
    "foothill_freeway": dict(year=1974, months=96, routes=["I 210", "CA 210", "CA 134"], boost=0.003, needs=FW, short="Foothill Freeway"),
    "simi_valley_freeway": dict(year=1974, months=72, routes=["CA 118"], boost=0.002, needs=FW, short="Simi Valley Fwy"),
    "century_freeway": dict(year=1993, months=132, routes=["I 105"], local_share=0.1, boost=0.002, needs=dict(techs=["freeways"], flags=["century_decree"]), short="Century Freeway"),
    "beverly_hills_freeway": dict(year=None, arterials=["Santa Monica Boulevard"], sector=[140, 230], local_share=0.2, boost=0, months=96, needs=dict(techs=["freeways"], year=1964), alt=True, gives=dict(nuisance=0.2), short="Beverly Hills Fwy"),
    "91_express_lanes": dict(year=1995, months=30, routes=["CA 91 EXPR"], cost_ipc=4000, local_share=0.2, boost=0.001, needs=dict(techs=["tollways"], projects=["artesia_riverside_freeway"]), short="91 Express Lanes"),
    "metro_expresslanes": dict(year=2012, months=18, routes=["I 110 EXPR", "I 10 EXPR"], local_share=0.3, boost=0.0005, needs=dict(techs=["tollways"], projects=["harbor_freeway"]), short="ExpressLanes"),
    "sepulveda_pass_carpool_lane": dict(year=2014, months=60, routes=["I 405"], sector=[180, 250], within=[10, 26], road_level=6, local_share=0.1, boost=0.001, needs=dict(techs=["wide_freeways"], projects=["san_diego_freeway"]), short="Sepulveda Pass"),
    "i405_oc_express_lanes": dict(year=2023, months=60, routes=["I 405 EXPR"], local_share=0.15, boost=0.001, needs=dict(techs=["tollways", "wide_freeways"], projects=["san_diego_freeway"]), short="405 Express"),
    # rail transit
    "metro_blue_line": dict(year=1990, months=60, light_rail=True, sector=[65, 112], within=[0, 42], local_share=0.6, boost=0.002, kind="transit", needs=dict(techs=["light_rail"], flags=["prop_a"]), short="Blue Line"),
    "metro_red_line": dict(year=1996, months=120, light_rail=True, sector=[185, 262], within=[0, 24], local_share=0.35, boost=0.002, kind="transit", needs=dict(techs=["light_rail"], flags=["prop_a"]), short="Red Line subway"),
    "metro_green_line": dict(year=1995, months=60, light_rail=True, sector=[40, 140], within=[15, 32], local_share=0.6, boost=0.001, kind="transit", needs=dict(techs=["light_rail"], flags=["prop_a"]), short="Green Line"),
    "metro_gold_line": dict(year=2003, months=48, light_rail=True, sector=[262, 20], within=[0, 60], local_share=0.5, boost=0.001, kind="transit", needs=dict(techs=["light_rail"], flags=["prop_c"]), short="Gold Line"),
    "metro_orange_line": dict(year=2005, months=30, site=[34.1686, -118.3765], sprite="station", overlay=True, local_share=0.5, boost=0.0005, kind="transit", needs=dict(flags=["prop_c"]), short="Orange Line busway"),
    "metro_expo_line": dict(year=2014, months=84, light_rail=True, sector=[148, 186], within=[0, 30], local_share=0.5, boost=0.001, kind="transit", needs=dict(techs=["light_rail"], flags=["prop_c"]), short="Expo Line"),
    "metro_k_line": dict(year=2022, months=96, light_rail=True, sector=[108, 160], within=[9, 30], local_share=0.4, boost=0.0005, kind="transit", needs=dict(techs=["light_rail"], flags=["measure_r"]), short="K Line"),
    "regional_connector": dict(year=2023, months=96, light_rail=True, within=[0, 3], local_share=0.4, boost=0.0005, kind="transit", needs=dict(techs=["light_rail"], projects=["metro_blue_line"], flags=["measure_r"]), short="Regional Connector"),
    "d_line_extension": dict(year=2026, months=132, light_rail=True, sector=[165, 200], within=[3, 16], local_share=0.35, boost=0.001, kind="transit", needs=dict(techs=["light_rail"], projects=["metro_red_line"], flags=["measure_r"]), short="Wilshire subway"),
    "kelker_de_leuw_plan_1925": dict(year=None, name="Subways and elevateds (the Kelker, De Leuw plan)", kind="transit", arterials=["Wilshire Boulevard", "South Vermont Avenue", "South Broadway"], within=[0, 14], cost_ipc=60000, local_share=0.6, boost=0, months=96, needs=dict(flags=["subway_1926"]), alt=True, short="1925 subway"),
    "alweg_monorail_offer_1963": dict(year=None, name="The Alweg monorail", kind="transit", arterials=["Wilshire Boulevard", "Ventura Boulevard"], cost_ipc=20000, local_share=0.3, boost=0, months=60, needs=dict(flags=["monorail"]), alt=True, short="Alweg monorail"),
    "scrtd_plan_1968": dict(year=None, name="Rapid transit (the 1968 five-corridor plan)", kind="transit", light_rail=True, within=[0, 34], local_share=0.35, boost=0, months=96, needs=dict(flags=["rapid_1968"]), alt=True, gives=dict(flags=["rapid_transit"]), short="1968 rapid transit"),
    # institutions
    "usc": private(1880, [34.0206, -118.2848], "campus", 0.001, "USC", months=18, gives=dict(amenity=0.3)),
    "caltech": private(1910, [34.1375, -118.1250], "campus", 0.001, "Caltech", gives=dict(amenity=0.3)),
    "ucla": dict(year=1929, months=36, site=[34.0722, -118.4427], sprite="campus", cost_ipc=3000, local_share=0.3, boost=0.002, needs=dict(pop=600000), gives=dict(amenity=0.4), short="UCLA"),
    "county_general_hospital": dict(year=1933, months=36, hist_start=1926, site=[34.0579, -118.2089], sprite="medical", local_share=0.15, boost=0.001, needs=dict(pop=700000), gives=dict(amenity=0.1), short="County General"),
    "jpl": private(1943, [34.2000, -118.1717], "nasa", 0.001, "JPL", months=48, needs=dict(projects=["caltech"]), gives=dict(jobs_share=0.002, amenity=0)),
    "cal_state_campuses": dict(year=1955, months=60, site=[34.0667, -118.1678], sprite="campus", cost_ipc=5000, local_share=0.15, boost=0.002, needs=dict(pop=2500000), gives=dict(amenity=0.3), short="Cal State"),
    # oil, movies, aircraft, cars: private money
    "los_angeles_city_oil_field": private(1895, [34.0659, -118.2677], "refinery", 0.003, "City oil field", months=12, needs=dict(flags=["city_oil"]), overlay=True, gives=dict(nuisance=0.3, amenity=0, flags=["oil"])),
    "el_segundo_refinery": private(1912, [33.9214, -118.4061], "refinery", 0.002, "El Segundo refinery", gives=dict(nuisance=0.5, amenity=0)),
    "signal_hill_oil_field": private(1922, [33.7993, -118.1656], "refinery", 0.008, "Signal Hill oil", months=12, gives=dict(nuisance=0.4, amenity=0, jobs_share=0.005)),
    "wilmington_oil_field": private(1937, [33.7710, -118.2247], "refinery", 0.002, "Wilmington oil", gives=dict(nuisance=0.4, amenity=0)),
    "nestor_studio_hollywood": private(1912, [34.0983, -118.3226], "theater", 0.002, "Nestor Studio", months=8, gives=dict(flags=["movies"])),
    "universal_city": private(1915, [34.1389, -118.3525], "theater", 0.003, "Universal City", needs=dict(flags=["movies"]), gives=dict(jobs_share=0.005)),
    "paramount_studios": private(1926, [34.0838, -118.3200], "theater", 0.002, "Paramount", needs=dict(flags=["movies"]), gives=dict(jobs_share=0.004)),
    "warner_first_national_burbank": private(1928, [34.1489, -118.3375], "theater", 0.002, "Warner Bros.", needs=dict(flags=["movies"]), gives=dict(jobs_share=0.003)),
    "fox_movietone_city": private(1928, [34.0513, -118.4104], "theater", 0.001, "Fox lot", months=12, needs=dict(flags=["movies"]), gives=dict(jobs_share=0.002)),
    "disney_studios_burbank": private(1940, [34.1569, -118.3250], "theater", 0.001, "Disney studios", months=18, needs=dict(flags=["movies"])),
    "central_manufacturing_district": private(1924, [34.0011, -118.2111], "mill", 0.002, "Vernon industry", months=36, gives=dict(nuisance=0.4, amenity=0)),
    "douglas_santa_monica": private(1924, [34.0158, -118.4514], "mill", 0.002, "Douglas", gives=dict(nuisance=0.2, amenity=0, flags=["aircraft"])),
    "lockheed_burbank": private(1929, [34.1950, -118.3500], "mill", 0.002, "Lockheed", months=12, gives=dict(nuisance=0.2, amenity=0, flags=["aircraft"])),
    "ford_long_beach": private(1930, [33.7700, -118.2150], "mill", 0.001, "Ford Long Beach", months=18, gives=dict(nuisance=0.2, amenity=0)),
    "gm_south_gate": private(1936, [33.9442, -118.1950], "mill", 0.002, "GM South Gate", months=18, gives=dict(nuisance=0.3, amenity=0)),
    "north_american_inglewood": private(1936, [33.9300, -118.3800], "mill", 0.003, "North American", months=12, needs=dict(flags=["aircraft"]), gives=dict(nuisance=0.2, amenity=0)),
    "douglas_long_beach": private(1941, [33.8260, -118.1460], "mill", 0.004, "Douglas Long Beach", months=12, needs=dict(flags=["aircraft"]), gives=dict(nuisance=0.2, amenity=0, jobs_share=0.005)),
    "calship_terminal_island": private(1942, [33.7611, -118.2514], "shipyard", 0.002, "Calship", months=10, needs=dict(flags=["deepwater"]), gives=dict(nuisance=0.2, amenity=0)),
    "hughes_culver_city": private(1943, [33.9750, -118.4170], "mill", 0.002, "Hughes Aircraft", months=18, needs=dict(flags=["aircraft"]), gives=dict(nuisance=0.15, amenity=0)),
    "gm_van_nuys": private(1947, [34.2247, -118.4489], "mill", 0.002, "GM Van Nuys", months=18, gives=dict(nuisance=0.3, amenity=0)),
    "lakewood_tract": private(1953, [33.8475, -118.1200], "mall", 0.003, "Lakewood", months=36, gives=dict(amenity=0.2)),
    "century_city": private(1964, [34.0556, -118.4169], "twin", 0.001, "Century City", months=36, overlay=True),
    # stadiums and halls
    "rose_bowl": dict(year=1922, months=12, site=[34.1610, -118.1680], sprite="stadium", local_share=0.5, boost=0.0005, needs=dict(pop=600000), short="Rose Bowl"),
    "la_memorial_coliseum": dict(year=1923, months=18, site=[34.0142, -118.2878], sprite="stadium", local_share=0.7, boost=0.001, needs=dict(pop=600000), short="Coliseum"),
    "wrigley_field_la": private(1925, [34.0075, -118.2661], "ballpark", 0.0003, "Wrigley Field", months=12),
    "memorial_sports_arena": dict(year=1959, months=18, site=[34.0130, -118.2850], sprite="arena", local_share=0.7, boost=0.0005, needs=dict(pop=4000000), short="Sports Arena"),
    "dodger_stadium": dict(year=1962, months=30, site=[34.0736, -118.2400], sprite="ballpark", local_share=0.2, boost=0.002, needs=dict(flags=["dodgers"]), short="Dodger Stadium"),
    "anaheim_stadium": dict(year=1966, months=24, site=[33.8003, -117.8828], sprite="ballpark", local_share=0.7, boost=0.001, needs=dict(pop=5000000), short="Anaheim Stadium"),
    "the_forum": private(1967, [33.9583, -118.3417], "arena", 0.0005, "The Forum", months=18),
    "staples_center": private(1999, [34.0431, -118.2672], "arena", 0.001, "Staples Center", months=20, overlay=True),
    "sofi_stadium": private(2020, [33.9530, -118.3390], "dome", 0.001, "SoFi Stadium", months=48),
    "intuit_dome": private(2024, [33.9451, -118.3431], "arena", 0.0005, "Intuit Dome", months=36),
    # landmarks
    "plaza_church": dict(year=1822, months=48, site=[34.0570, -118.2394], sprite="chapel", cost_ipc=8, boost=0.0005, short="Plaza Church"),
    "pico_house": private(1870, [34.0560, -118.2394], "hotel", 0.0003, "Pico House", months=12, sprite_opts=dict(color="#d8c8a4", roof="#7a4a38")),
    "bradbury_building": private(1894, [34.0505, -118.2479], "hall", 0.0003, "Bradbury Building", overlay=True, sprite_opts=dict(color="#a8684c")),
    "griffith_park": dict(year=1897, months=6, site=[34.1333, -118.3000], sprite="zoo", cost_ipc=200, boost=0.001, needs=dict(pop=60000), gives=dict(amenity=0.8), short="Griffith Park"),
    "venice_canals": private(1906, [33.9836, -118.4653], "fair", 0.001, "Venice of America", months=18, gives=dict(amenity=0.6)),
    "santa_monica_pier": dict(year=1910, months=18, site=[34.0086, -118.4986], sprite="ship", on_water=True, cost_ipc=200, boost=0.0005, needs=dict(pop=200000), gives=dict(amenity=0.5), short="Santa Monica Pier"),
    "colorado_street_bridge": dict(year=1913, months=18, site=[34.1447, -118.1636], sprite="bridge", boost=0.0003, needs=dict(techs=["automobile"]), short="Colorado St Bridge"),
    "watts_towers": private(1954, [33.9387, -118.2410], "monument", 0.0002, "Watts Towers", months=396, gives=dict(amenity=0.3)),
    "hollywood_bowl": dict(year=1922, months=12, site=[34.1128, -118.3389], sprite="theater", cost_ipc=400, boost=0.0005, needs=dict(pop=600000), gives=dict(amenity=0.4), short="Hollywood Bowl"),
    "hollywood_sign": private(1923, [34.1341, -118.3216], "monument", 0.0005, "Hollywoodland sign", months=6, overlay=True),
    "la_central_library": dict(year=1926, months=24, site=[34.0503, -118.2550], sprite="museum", overlay=True, cost_ipc=2500, boost=0.0005, needs=dict(pop=700000), short="Central Library"),
    "la_city_hall": dict(year=1928, months=24, site=[34.0536, -118.2430], sprite="tower", sprite_opts=dict(color="#e0d8c0", height=36, crown="step", glass="#f3e3a2"), overlay=True, boost=0.001, needs=dict(pop=900000), short="City Hall"),
    "sixth_street_viaduct": dict(year=1932, months=18, site=[34.0381, -118.2269], sprite="bridge", overlay=True, cost_ipc=2500, local_share=0.5, boost=0.0003, needs=dict(techs=["automobile"]), short="6th St Viaduct"),
    "griffith_observatory": dict(year=1935, months=24, site=[34.1183, -118.3003], sprite="museum", boost=0.0005, needs=dict(projects=["griffith_park"]), gives=dict(amenity=0.5), short="Observatory"),
    "disneyland": private(1955, [33.8100, -117.9200], "fair", 0.004, "Disneyland", months=14, needs=dict(techs=["freeways"]), gives=dict(amenity=0.5, jobs_share=0.002)),
    "bunker_hill_redevelopment": dict(year=1969, months=120, site=[34.0520, -118.2503], sprite="tower", overlay=True, cost_ipc=6000, local_share=0.4, boost=0.0005, needs=dict(flags=["bunker_cleared"]), short="Bunker Hill"),
    "music_center": dict(year=1964, months=36, site=[34.0564, -118.2486], sprite="theater", overlay=True, local_share=0.3, boost=0.0005, needs=dict(pop=5000000), gives=dict(amenity=0.3), short="Music Center"),
    "lacma": dict(year=1965, months=30, site=[34.0633, -118.3592], sprite="museum", local_share=0.4, boost=0.0005, needs=dict(pop=5000000), gives=dict(amenity=0.4), short="LACMA"),
    "la_convention_center": dict(year=1971, months=30, site=[34.0397, -118.2703], sprite="convention", cost_ipc=4000, boost=0.001, needs=dict(pop=6000000), short="Convention Center"),
    "library_tower": private(1989, [34.0510, -118.2542], "tower", 0.001, "Library Tower", months=36, overlay=True, sprite_opts=dict(color="#d6d2c4", height=54, crown="step", glass="#d6dde0")),
    "getty_center": private(1997, [34.0775, -118.4750], "museum", 0.001, "Getty Center", months=96, gives=dict(amenity=0.5)),
    "cathedral_our_lady_of_angels": private(2002, [34.0583, -118.2458], "chapel", 0.0003, "Cathedral", months=36, overlay=True),
    "disney_concert_hall": dict(year=2003, months=48, site=[34.0553, -118.2500], sprite="theater", overlay=True, sprite_opts=dict(color="#c8cdd2"), local_share=0.15, boost=0.0005, needs=dict(projects=["music_center"]), gives=dict(amenity=0.4), short="Disney Hall"),
    "wilshire_grand": private(2017, [34.0500, -118.2593], "tower", 0.0005, "Wilshire Grand", months=36, overlay=True, sprite_opts=dict(color="#9aa3a8", height=58, crown="slant", glass="#cfe0ea")),
}

KIND_FIX = {"streetcar": "transit", "tunnel": "transit"}
NAME = {
    "zanja_madre": "The Zanja Madre", "los_angeles_independence_railroad": "Santa Monica railroad", "southern_pacific_1876": "Southern Pacific main line",
    "santa_fe_california_southern": "The Santa Fe", "salt_lake_route": "Salt Lake Route", "union_station": "Union Station",
    "spring_sixth_street_horsecar": "Spring and Sixth horsecars", "los_angeles_railway": "Los Angeles Railway (Yellow Cars)", "pacific_electric": "Pacific Electric (Red Cars)",
    "hollywood_subway": "Subway Terminal and Hollywood Subway", "la_county_flood_control_district": "County flood control works",
    "la_river_channelization": "Concrete channel for the Los Angeles River", "cahuenga_pass_hollywood_freeway": "Hollywood Freeway",
    "artesia_riverside_freeway": "Artesia and Riverside Freeways", "foothill_freeway": "Foothill and Ventura Freeways (210 and 134)",
    "lax_mines_field": "Mines Field, now LAX", "state_water_project_arrival": "State Water Project", "i405_oc_express_lanes": "405 Express Lanes",
}

# ------------------------------------------------------------------ events
# What each real decision does. Options are [the real choice] + the researched alternatives, in order.
# growth is per year for `months`; revenue is a share of tax income; money is a share of a year of
# everyone's earnings (the city's own tax take is about 0.03 of that).


def o(hint, result="", alt=False, label=None, **effects):
    d = dict(hint=hint, effects=effects)
    if result:
        d["result"] = result
    if alt:
        d["alt"] = True
    if label:
        d["label"] = label
    return d


D = {
    "founding_pueblo_1781": [o("A town that grows its own grain."), o("The friars keep the land and the labour.", growth=-0.004, months=240), o("Cheaper, until the ships do not come.", money=-0.002, growth=-0.005, months=240)],
    "ord_survey_1849": [o("Cash for the survey, then lots to auction."), o("Saves the treasury, and the surveyor gets the best of downtown.", money=0.01), o("No land boom and no lot money.", money=-0.01, growth=-0.006, months=180)],
    "water_lease_1868": [o("A company lays the pipes for thirty years."), o("Cash today; the river is no longer yours.", money=0.03, growth=-0.002, months=360), o("Dear, and the water stays public.", money=-0.04, growth=0.0008, months=240)],
    "los_angeles_san_pedro_railroad_1869": [o("A county and city subscription for 21 miles to the harbor."), o("The wagons keep their trade.", growth=-0.01, months=120), o("It may be a long wait.", growth=-0.006, months=120)],
    "southern_pacific_subsidy_vote_1872": [o("About $600,000 and the little railroad, for a place on the main line."), o("A rival road, if it ever gets built.", money=0.005, growth=-0.008, months=144), o("The main line may go somewhere else.", money=0.01, growth=-0.012, months=180)],
    "great_drought_1864": [o("The ranchos break up into farms and town lots."), o("Debt at ruinous interest.", revenue=-0.15, months=48), o("The grass is no better over the line.", money=-0.004)],
    "boom_collapse_1888": [o("Advertise the climate to the Midwest.", money=-0.002), o("Balance the books and wait.", money=0.008, growth=-0.005, months=120), o("Factories before there is cheap fuel.", money=-0.005, growth=-0.002, months=120)],
    "doheny_oil_strike_1892": [o("Derricks among the houses.", flag="city_oil"), o("No city field.", result="The derricks go up outside the city line.", growth=-0.002, months=120), o("Slower, tidier drilling.", flag="city_oil", revenue=-0.02, months=120)],
    "free_harbor_fight_1897": [o("The engineers choose San Pedro."), o("Ships sooner, on a railroad's terms.", money=0.005, growth=-0.002, months=240), o("Two half harbors.", money=-0.006, growth=-0.0008, months=240)],
    "municipal_water_1902": [o("Buy back the works.", money=-0.015), o("The company keeps the meters.", money=0.005, revenue=-0.02, months=360), o("Two sets of pipes.", growth=-0.001, months=120)],
    "aqueduct_bonds_1905": [o("Water from the Owens Valley, more than 200 miles away.", flag="owens_water"),
                            o("The town can be only as big as its river.", result="Los Angeles will live within its river.", money=0.006, growth=-0.012, months=600, flag="river_only"),
                            o("Wells and reservoirs, while the water table lasts.", growth=-0.006, months=480)],
    "aqueduct_bonds_1907": [o("The full line, about ten to one in favour."), o("Cheaper now, dearer later.", money=0.01, growth=-0.002, months=240), o("Someone else sells you the water.", money=0.02, growth=-0.004, months=360, unflag="owens_water")],
    "shoestring_annexation_1906": [o("A half-mile strip to the harbor's doorstep."), o("Rent the docks.", growth=-0.001, months=180), o("Dredge your own, on a worse shore.", money=-0.02, growth=-0.0005, months=120)],
    "residence_district_ordinance_1908": [o("Industry here, homes there, by ordinance."), o("Fight each smell in court.", revenue=-0.01, months=60), o("Covenants cover some streets and not others.", growth=-0.0003, months=120)],
    "harbor_consolidation_1909": [o("Harbor bonds in exchange for the harbor towns.", money=-0.005, flag="harbor_city"), o("A port run by three cities.", flag="harbor_city", revenue=-0.02, months=360), o("No municipal port.", money=0.01, growth=-0.004, months=240)],
    "hollywood_annexed_1910": [o("Water and sewers for a new district."), o("Another tax roll outside yours.", revenue=-0.012, months=600), o("A second water district.", revenue=-0.008, months=600)],
    "harriman_election_1911": [o("The reform mayor stays."), o("A Socialist city hall; capital grows wary.", revenue=-0.05, months=48, growth=-0.001), o("Peace at a price.", money=-0.002, growth=0.0002, months=60)],
    "flood_1914": [o("A county district to hold the rivers back.", money=-0.002, flag="county_flood"), o("Keep the river bottoms open.", growth=-0.001, months=240), o("Every owner builds his own levee.", growth=-0.002, months=240)],
    "san_fernando_valley_annexed_1915": [o("No water outside the city limits, so the Valley joins."), o("Sell the water and stay small.", money=0.01, revenue=-0.04, months=900), o("A dry Valley stays farmland.", growth=-0.006, months=240)],
    "municipal_power_1917": [o("The city makes and sells its own electricity.", money=-0.006, revenue=0.02, months=600), o("A rent from Edison.", money=0.008), o("Power for street lamps and pumps only.", revenue=-0.005, months=600)],
    # The national rules charge a zoned city 0.15% of growth a year; the real curve is a zoned city's, so the real choice gives it back.
    "zoning_ordinance_1921": [o("Single-family zones over most residential land. From now on you say what goes where.", adopt="zoning", growth=0.0015, months=1300),
                              o("Industry kept apart; everything else is the builder's choice."),
                              o("Apartments and shops along every car line.", adopt="zoning", growth=0.0018, revenue=-0.01, months=1300)],
    "major_traffic_street_plan_1924": [o("Wider streets for motor cars; transit waits."), o("Subways before boulevards.", money=-0.03, growth=0.0006, months=360, flag="subway_1926"), o("Downtown belongs to the streetcar.", growth=-0.001, months=120)],
    "consolidations_1925": [o("Their water comes with their taxes."), o("Outside the city, inside the water district.", revenue=-0.006, months=600), o("Their own wells and bonds.", revenue=-0.01, months=600)],
    "union_station_vote_1926": [o("One station at the Plaza for three railroads.", flag="union_station"), o("Trains above the streets.", money=-0.005, growth=-0.0005, months=120),
                                o("A station, and bonds for tunnels as the 1925 plan drew them.", money=-0.04, growth=0.0008, months=360, flag="subway_1926")],
    "mexican_repatriation_1931": [o("Raids and repatriation trains. Many of those sent away were citizens."), o("Relief for anyone in need.", money=-0.003), o("City and county stay out of it.")],
    "colorado_river_bonds_1931": [o("Bond for an aqueduct in the depth of the Depression.", flag="colorado"), o("Spend nothing until the taps slow.", growth=-0.002, months=240), o("More from the Owens and Mono.", money=-0.01, growth=-0.0015, months=240)],
    "flood_1938": [o("The Corps of Engineers lines the rivers with concrete.", flag="channelize"),
                   o("Buy the flood plain and keep it green.", money=-0.03, growth=-0.001, months=120, flag="olmsted"),
                   o("Dams in the canyons, a natural river below.", money=-0.008)],
    "shaw_recall_1938": [o("Voters throw the mayor out."), o("Two more years of the same.", revenue=-0.03, months=30), o("The courts are slow.", revenue=-0.02, months=36)],
    "freeway_master_plan_1947": [o("A network of roads, paid for by gas taxes."), o("Trains in the freeway medians.", money=-0.03, growth=0.0008, months=360, flag="median_rail"), o("Fewer freeways; keep the interurbans.", money=0.005, growth=-0.001, months=240)],
    "smog_control_district_1947": [o("Permits and fines, countywide."), o("Each town polices its own smoke.", growth=-0.0005, months=240), o("Years pass before anyone acts.", growth=-0.001, months=120)],
    "lakewood_1950": [o("A new city that buys its services from the county."), o("Long Beach takes it in."), o("The county governs it.", revenue=-0.003, months=600)],
    "public_housing_fight_1953": [o("The voters say no and the projects are cancelled."), o("Ten thousand homes, over the voters' objections.", money=-0.008, growth=0.0006, months=180), o("A smaller programme on empty land.", money=-0.003, growth=0.0002, months=120)],
    "height_limit_repealed_1956": [o("Towers may rise where the zoning allows."), o("A low skyline, and offices go elsewhere.", growth=-0.0005, months=240), o("Towers downtown only.")],
    "dodgers_referendum_1958": [o("Chavez Ravine goes to the ball club.", flag="dodgers"), o("The team must find another home.", money=-0.001, flag="chavez_park"), o("The city keeps the deed and collects rent.", flag="dodgers", revenue=0.002, months=360)],
    "bunker_hill_renewal_1959": [o("Clear the hill and sell it for towers.", money=-0.003, flag="bunker_cleared"), o("The old houses and their tenants stay.", money=-0.002), o("Half a renewal.", flag="bunker_cleared", growth=-0.0002, months=120)],
    "last_red_car_1961": [o("Buses on the freeways.", end_streetcars=1), o("Keep the private right of way and run modern trains.", money=-0.02, growth=0.0008, months=360, end_streetcars=1, flag="long_beach_rail"),
                          o("A subsidy every year to keep the cars running.", revenue=-0.012, months=600, flag="kept_streetcars")],
    "proposition_14_1964": [o("Repeals the fair housing law; the courts later strike it down."), o("The fair housing law stands.", growth=0.0002, months=60), o("A broader law for all housing.", growth=0.0003, months=60)],
    "transit_vote_1968": [o("44% in favour; 60% was needed."), o("A half-cent for five rapid transit corridors.", money=-0.03, growth=0.001, months=480, flag="rapid_1968"), o("A shorter line voters might pass.", money=-0.012, growth=0.0004, months=360, flag="rapid_1968")],
    "century_freeway_lawsuit_1972": [o("A smaller freeway, with rail and replacement housing.", flag="century_decree"), o("The route stays houses.", money=0.001, growth=-0.0005, months=120), o("Ten lanes, as drawn.", money=-0.005, growth=0.0003, months=120, flag="century_decree")],
    "bradley_elected_1973": [o("A new coalition takes City Hall."), o("Four more years of Yorty.", growth=-0.0003, months=48), o("A third way.")],
    "transit_vote_1974": [o("46% in favour."), o("A penny for 145 miles of rapid transit.", money=-0.03, growth=0.001, months=360, flag="rapid_1968"), o("More buses.", money=-0.006, growth=0.0003, months=120)],
    "transit_vote_1976": [o("Both measures fail."), o("A countywide system.", money=-0.03, growth=0.001, months=360, flag="rapid_1968"), o("A starter line under Wilshire.", money=-0.012, growth=0.0004, months=240)],
    "proposition_13_1978": [o("Property taxes capped at 1% of value."), o("A smaller cut.", revenue=0.04, months=360, growth=-0.0003), o("The bills keep rising with prices.", revenue=0.08, months=360, growth=-0.0007)],
    "proposition_a_1980": [o("A half-cent for buses and rail.", flag="prop_a"), o("No money for rail.", money=0.004, growth=-0.0008, months=240), o("Every penny to rails; bus fares rise.", flag="prop_a", revenue=-0.004, months=360)],
    "olympics_1984": [o("A private committee carries the risk."), o("The city signs for any loss.", money=-0.015, growth=0.0005, months=120), o("No Games.", growth=-0.001, months=60)],
    "methane_explosion_1985": [o("The subway bends north through Hollywood."), o("Sealed tunnels under Wilshire.", money=-0.008, growth=0.0004, months=360), o("Trains over or on the boulevard.", money=-0.002, growth=0.0001, months=240)],
    "proposition_u_1986": [o("Commercial building capacity cut roughly in half."), o("Build as before.", growth=0.0005, months=240), o("Limits only where the traffic is.", growth=0.0002, months=240)],
    "blue_line_and_proposition_c_1990": [o("A second half-cent, by a whisker.", flag="prop_c"), o("The first half-cent only.", money=0.004, growth=-0.0006, months=240), o("Buses and carpool lanes.", money=-0.002, growth=0.0002, months=120)],
    "subway_funding_ban_1998": [o("No more local sales tax for tunnels."), o("Carry the subway east and west now.", money=-0.02, growth=0.0006, months=240), o("A pause, not a ban.", money=-0.004, growth=0.0002, months=120)],
    "valley_secession_2002": [o("The city stays whole."), o("Two cities and two tax rolls.", revenue=-0.08, months=600), o("Boroughs with their own councils.", money=-0.002)],
    "measure_r_2008": [o("A half-cent for thirty years of building.", flag="measure_r"), o("Wait.", growth=-0.0008, months=180), o("A quarter-cent and a shorter list.", revenue=-0.002, months=240, flag="measure_r")],
    "measure_m_2016": [o("The half-cent with no end date."), o("No new money.", growth=-0.0005, months=180), o("Thirty years, then ask again.", growth=-0.0001, months=180)],
    "proposition_hhh_2016": [o("$1.2 billion in bonds for supportive housing.", money=-0.002), o("Spend on shelters now.", money=-0.001), o("A smaller bond with a cost cap.", money=-0.001)],
    "measure_s_2017": [o("Building goes on."), o("A two-year freeze on rezonings.", growth=-0.001, months=36), o("Plans updated on a timetable.", money=-0.0005)],
    "olympics_awarded_2017": [o("The Games come back in 2028."), o("Risk getting nothing.", money=-0.0003), o("No guarantee, no Games.", growth=-0.0002, months=60)],
    "measure_ula_2022": [o("A transfer tax on expensive sales for housing.", revenue=0.01, months=60, growth=-0.0002), o("No new tax."), o("New apartments exempt.", revenue=0.007, months=60)],
    "palisades_and_eaton_fires_2025": [o("Permits waived to rebuild as before."), o("The burnt ridges stay open land.", money=-0.006, growth=-0.0003, months=60), o("Wider roads, fewer homes, harder houses.", money=-0.003)],
    "mayoral_election_2026": [o("The challenger wins."), o("The incumbent stays."), o("A newcomer gets a hearing.", money=-0.0002)],
}

# Things that happen to the city whatever you do.
FX = {
    # Flood figures are the storm's weight in the game's flood model, in inches of three-day rain over the whole watershed,
    # set so the same storm on a town like the real one does about the real harm. Gauge peaks were higher or are not recorded.
    "flood_1815": dict(flood=9), "flood_1825": dict(flood=9), "great_flood_1862": dict(flood=14),
    "flood_1914": dict(flood=10, money=-0.002), "new_years_flood_1934": dict(flood=7.5), "flood_1938": dict(flood=11.2, money=-0.002),
    "smallpox_1863": dict(epidemic=0.025),
    "fort_tejon_earthquake_1857": dict(money=-0.002), "long_beach_earthquake_1933": dict(money=-0.005),
    "signal_hill_oil_boom_1921": dict(revenue=0.06, months=108), "st_francis_dam_1928": dict(money=-0.001), "bel_air_fire_1961": dict(money=-0.001), "baldwin_hills_dam_1963": dict(money=-0.0005),
    "watts_1965": dict(money=-0.002), "sylmar_earthquake_1971": dict(money=-0.003), "unrest_1992": dict(money=-0.002),
    "northridge_earthquake_1994": dict(money=-0.008), "woolsey_fire_2018": dict(money=-0.001),
    "palisades_and_eaton_fires_2025": dict(money=-0.003),
    "wartime_aircraft_boom_1943": dict(revenue=0.1, months=30),
    # The aircraft bust is already in the real curve, so what it takes away comes back after 1998.
    "aerospace_bust_1990": dict(shock=dict(depth=0.008, months=60, revenue=0.08, real_have=6,
                                           mitigators=["port_of_los_angeles", "port_of_long_beach", "lax_mines_field", "usc", "ucla", "universal_city", "containers"])),
    "subway_funding_ban_1998": dict(growth=0.008, months=60),
    "great_recession_2009": dict(revenue=-0.05, months=30),
    "covid_2020": dict(revenue=-0.05, months=18),
}
MOVE = {"zanja_madre_1781": (1781, 10), "founding_pueblo_1781": (1781, 11)}
BIG = {"southern_pacific_arrives_1876", "santa_fe_arrives_1885", "aqueduct_opens_1913", "first_hollywood_studio_1911", "signal_hill_oil_boom_1921",
       "st_francis_dam_1928", "flood_1938", "colorado_river_water_1941", "watts_1965", "northridge_earthquake_1994", "palisades_and_eaton_fires_2025"}
SKIP_IF = {"zoning_ordinance_1921": "zoning", "aqueduct_bonds_1907": "river_only"}

# Choices the research has no decision for.
EXTRA_EVENTS = [
    dict(id="alt_alweg_monorail_1963", year=1963, month=6, title="Alweg offers to build a monorail", category="transport", kind="decision",
         text="Alweg, the firm behind Seattle's monorail, offers to build Los Angeles one and be repaid from the fares. The transit authority doubts the revenue will cover it.",
         decision=dict(question="Take Alweg's offer of a monorail?", months=10, real="The offer was not taken up.", options=[
             dict(label="Decline and keep studying", hint="What really happened.", historical=True, effects={}),
             dict(label="Accept the monorail", hint="If the fares fall short, the city pays.", alt=True,
                  effects=dict(money=-0.012, growth=0.0006, months=360, flag="monorail")),
         ])),
]

# ------------------------------------------------------------------ the rest of the pack
# Zoning is not here: it arrives through the 1921 decision.
REAL_ADOPTION = dict(roads2=1851, telegraph=1860, gasworks=1867, railroad=1869, waterworks=1869, horsecar=1874, telephone=1879, electric_light=1883,
                     paving=1887, electric_streetcar=1888, sewers=1894, steel_frame=1903, automobile=1910, public_health=1915, ac_commercial=1925,
                     highways=1925, airport=1928, flood_control=1928, freeways=1940, ac_home=1951, interstate=1956, containers=1960,
                     jet_airport=1959, floodplain_rules=1980, light_rail=1985, tollways=1993, internet=1995, wide_freeways=1995,
                     light_rail_note="authority to build dates to the 1980s; the first modern line opened in 1990",
                     zoning_note="citywide code in 1921, offered as a decision", wind_codes_note="no city-wide wind code on record")
FLAG_NAMES = dict(owens_water="Needs the Owens Valley water bonds (a decision in 1905)", harbor_city="Needs the harbor towns brought in (a decision in 1909)",
                  county_flood="Needs a county flood control district (a decision in 1914)", channelize="Needs the plan to channel the river (a decision in 1938)",
                  olmsted="Needs the flood plain bought for parks (a decision in 1938)", colorado="Needs the Colorado River bonds (a decision in 1931)",
                  union_station="Needs the 1926 vote for a union station", city_oil="Needs drilling allowed in town (a decision in 1892)",
                  movies="Needs a film studio", aircraft="Needs an aircraft maker", deepwater="Needs a deepwater harbor", dodgers="Needs the Dodger contract (a vote in 1958)",
                  bunker_cleared="Needs the Bunker Hill clearance (a decision in 1959)", century_decree="Needs the Century Freeway settled in court (1972)",
                  prop_a="Needs Proposition A, the 1980 transit tax", prop_c="Needs Proposition C, the 1990 transit tax", measure_r="Needs Measure R (2008)",
                  subway_1926="Needs a vote for subways (1924 or 1926)", rapid_1968="Needs a rapid transit vote won (1968 to 1976)", monorail="Needs the monorail accepted (1963)")
# Highways the state paves, free, once Divided highways is adopted (refs as OpenStreetMap writes them).
HIGHWAY_ROUTES = ["US 101", "I 5", "US 99 Hist", "US 66 Hist", "I 10", "CA 14", "CA 57", "CA 55", "CA 22", "CA 71", "CA 73"]
BUSINESS_FLAGS = {}
SOURCES = [
    dict(what="History timeline, decisions, population, income and jobs series", name="Researched for this pack from {n_pages} cited pages (U.S. Census, BEA, Wikipedia, UCLA ITS and others); every event carries its own links in the pack file", url="https://www.census.gov/", licence="Facts; see each source"),
    dict(what="Project dates, lengths and recorded costs", name="Researched for this pack; each project carries its own links. Freeways that opened in stages are dated to one year chosen for the game, some recorded costs are bonds or appropriations, and prices without a recorded cost are game estimates", url="", licence="Facts; see each source"),
    dict(what="Years the real city adopted each technology", name="Railroad, mule cars, electric streetcars, highways, airport, freeway and toll roads follow the record; telegraph, gas, water, telephone, electric light, paving, sewers, steel frame, automobile, mosquito control, air conditioning, containers, jets, floodplain rules and broadband are approximate dates set for the game", url="", licence="Mixed: see text"),
    dict(what="Landmark and project sites", name="Latitude and longitude of well-known sites, placed by hand to the nearest half-mile tile", url="", licence="Approximate"),
]
DEMOGRAPHICS_NOTE = "Real figures are the census counts for the city of Los Angeles (Los Angeles County where the city series has gaps). Your city's mix is modelled: newcomers arrive in the proportions the census shows for the period, so a city that grows at a different time fills with different people."

# The real metro filled in far more densely after the war than the ordinary block allows.
HOME_DENSITY = [[1950, 1.0], [1980, 1.83], [2000, 2.0], [2020, 2.08]]
