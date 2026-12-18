"""Las Vegas: the game's decisions about the researched facts.

The research files (research/lasvegas_*.json) hold the sourced history. This file says which
of it is playable and how much it matters. These numbers are design, not history.

    python3 tools/curate.py lasvegas             # writes tools/cities/lasvegas.curated.json
    python3 tools/build_city.py lasvegas --offline
    node tools/check_city.mjs lasvegas           # every reference resolves
    node tools/sim_check.mjs lasvegas            # the history still replays
"""

# ------------------------------------------------------------------ the yardstick
# Clark County is the whole metro area, and most of its people live on this map. No sourced
# resident count exists for 1905-09 (the 3,000 at the auction were bidders and visitors), so the
# 1,500 the game starts with is our estimate.
BENCH = dict(
    seed=[[1905.38, 1500]],
    early="county_population", late="metro_population", blend=(1940, 1990),
    note="Yardstick population: Clark County's census counts, with the Census Bureau's yearly estimates for the latest years. The county is the whole Las Vegas metro area; a few of its towns lie off this map. The 1,500 at the founding is the game's estimate.",
)
GOAL = ("Real Las Vegas stood highest against the rest of the country in {peak_year}, when income per person was {peak_pct}% of the national figure. "
        "Its largest size is today's: {late_pop:,} people in {late_year}. Reach both and you have matched it. Pass them and you have built a {name} that never was.")
START = dict(funds=9000, pop=1500,
             text="May 1905. Senator William Clark's railroad is auctioning lots on the desert beside its new depot, in hundred-degree heat. There is water from the springs, a tent town across the tracks, and not much else.")

# ------------------------------------------------------------------ projects
PRIVATE = "Built with private money; no construction cost was found."


def resort(year, lat, lon, note, short, boost=0.001, months=24, needs=("us_91_los_angeles_highway",), color="#d9b48f", roof="#8a4b3a", jobs=0.006, **extra):
    """A casino resort: private money, so it arrives by itself once gambling is licensed and the road or airport serves it."""
    g = dict(year=year, auto=True, months=months, site=[lat, lon], sprite="hotel", sprite_opts=dict(color=color, roof=roof),
             overlay=True, boost=boost, short=short, real_note=note,
             gives=dict(amenity=0.1, jobs_share=jobs),
             needs=dict(year=int(year - months / 12), flags=["gaming"], projects=list(needs)))
    g.update(extra)
    return g


def private(year, note=PRIVATE, months=12, **g):
    """Any other private or federal work that arrives by itself."""
    needs = g.pop("needs", {})
    needs.setdefault("year", int(year - months / 12))
    return dict(year=year, auto=True, months=months, needs=needs, real_note=note, **g)


JET = ("alamo_field_mccarran",)
MEGA = ("alamo_field_mccarran", "snwp_first_stage")

P = {
    # railroads and stations
    "splasl_railroad_southwest": dict(year=1905, rail=["S", "SW"], local_share=0.001, boost=0.008, months=6, needs=dict(techs=["railroad"]), short="SPLA&SL west"),
    "splasl_railroad_northeast": dict(year=1905, rail=["NE", "N"], local_share=0.001, boost=0.008, months=6, needs=dict(techs=["railroad"]), short="SPLA&SL east"),
    "las_vegas_tonopah_railroad": dict(year=1907, site=[36.1780, -115.1480], sprite="station", overlay=True, cost_ipc=60, local_share=0.1, boost=0.002, months=12, needs=dict(techs=["railroad"]), short="LV&T"),
    "boulder_city_branch": private(1931, "Built by the Union Pacific; no cost was found.", rail=["SE", "E"], boost=0.002, needs=dict(techs=["railroad"]), short="Boulder branch", kind="railroad"),
    "union_pacific_depot_1940": dict(year=1940, site=[36.17175, -115.14651], sprite="station", overlay=True, cost_ipc=300, local_share=0.1, boost=0.001, months=12, needs=dict(techs=["railroad"]), short="UP depot"),
    "amtrak_desert_wind": dict(year=1979, site=[36.17175, -115.14651], sprite="station", overlay=True, cost_ipc=200, local_share=0.1, boost=0.0003, months=12, needs=dict(techs=["railroad"]), short="Desert Wind"),
    "brightline_west": dict(year=None, alt=True, name="Brightline West high-speed train", site=[36.0550, -115.1720], sprite="station", cost_ipc=100000, local_share=0.02, boost=0, months=60, needs=dict(year=2024, techs=["railroad"]), short="Brightline"),
    "california_nevada_maglev": dict(year=None, alt=True, site=[36.0600, -115.1700], sprite="station", cost_ipc=200000, local_share=0.05, boost=0, months=96, gives=dict(flags=["maglev"], amenity=0.3), needs=dict(year=1990), short="Maglev"),

    # railroad-town industry, the dam, the war and power
    "railroad_ice_plant": private(1908, "Recorded cost: $300,000 for the 1908 Pacific Fruit Express plant, paid by the railroad.", site=[36.1649, -115.1502], sprite="mill", overlay=True, boost=0.001, needs=dict(projects=["splasl_railroad_southwest"]), short="Ice plant"),
    "railroad_shops": private(1911, "Built by the railroad; no cost was found.", months=18, site=[36.1686, -115.1522], sprite="mill", overlay=True, boost=0.003, gives=dict(jobs_share=0.04, nuisance=0.1), needs=dict(projects=["splasl_railroad_southwest"]), short="Railroad shops"),
    "hoover_dam": private(1936, "Recorded cost: $49 million in the 1931 budget, federal money repaid from power sales.", months=60, site=[36.01556, -114.73778], sprite="dam", on_water=True, boost=0.012, gives=dict(amenity=0, jobs_share=0.05, flags=["dam"]), needs=dict(year=1931), short="Boulder Dam"),
    "hoover_power_to_las_vegas": dict(year=1937, site=[36.1600, -115.1400], sprite="powerhouse", overlay=True, cost_ipc=150, local_share=0.2, boost=0.004, months=12, gives=dict(amenity=0, flags=["dam_power"]), needs=dict(projects=["hoover_dam"], techs=["electric_light"]), short="Dam power"),
    "basic_magnesium_plant": private(1942, "Recorded cost: about $140 million, all federal war money.", months=12, site=[36.044, -115.003], sprite="mill", boost=0.010, gives=dict(nuisance=0.4, amenity=0, jobs_share=0.06, flags=["basic"]), needs=dict(flags=["dam"]), short="Basic Magnesium"),
    "bmi_lake_mead_pipeline": private(1942, "Built with federal war money; no cost was found.", boost=0.002, needs=dict(projects=["basic_magnesium_plant"]), short="BMI pipeline", kind="water", site=[36.0300, -114.9500], sprite="pumps", gives=dict(amenity=0)),
    "henderson_chemical_complex": private(1948, "Recorded price: the State of Nevada agreed to buy the idle plant for $24 million, $1 down.", site=[36.040, -114.990], sprite="refinery", overlay=True, boost=0.003, gives=dict(nuisance=0.4, amenity=0, jobs_share=0.02), needs=dict(projects=["basic_magnesium_plant"]), short="Henderson works"),
    "clark_generating_station": private(1955, "Built by the power company; no cost was found.", months=24, site=[36.0875, -115.051], sprite="powerhouse", boost=0.003, gives=dict(nuisance=0.3, amenity=0), short="Clark station"),
    "nellis_solar": private(2007, "Recorded cost: $100 million, none of it paid by the Air Force.", site=[36.25833, -115.05278], sprite="solar", boost=0.0003, gives=dict(amenity=0), short="Nellis Solar"),
    "nevada_solar_one": private(2007, "Recorded cost: $266 million, private.", site=[35.80, -114.9767], sprite="solar", boost=0.0003, gives=dict(amenity=0), short="Solar One"),
    "copper_mountain_solar": private(2010, "Recorded cost: about $141 million for the first 48 MW, private.", site=[35.7833, -114.9917], sprite="solar", boost=0.0003, gives=dict(amenity=0), short="Copper Mountain"),

    # water, sewage and floods
    "las_vegas_springs_waterworks": private(1905, "Laid by the railroad's Land and Water Company; no cost was found.", site=[36.170785, -115.190535], sprite="waterworks", boost=0.003, gives=dict(amenity=0), short="Springs waterworks"),
    "artesian_wells": private(1907, "Drilled by landowners; neither a cost nor a firm date for the first well was found.", site=[36.1850, -115.1700], sprite="pumps", boost=0.001, gives=dict(amenity=0), short="Artesian wells"),
    "las_vegas_valley_water_district": dict(year=1954, site=[36.1720, -115.1900], sprite="waterworks", overlay=True, local_share=0.2, boost=0.004, months=48, gives=dict(amenity=0, flags=["water_district"]), needs=dict(flags=["public_water"]), short="Water District",
                                            real_note="Recorded cost: the $8.7 million bond issue of 1954, which bought the railroad's water system and built the first new works."),
    "snwp_first_stage": dict(year=1971, site=[36.065, -114.805], sprite="pumps", on_water=True, local_share=0.3, boost=0.006, months=48, gives=dict(amenity=0, flags=["lake_water"]), needs=dict(flags=["lake_mead_line"]), short="Lake Mead water",
                             real_note="Recorded cost: $52.9 million for the first stage, finished in July 1971; federal money, repaid by local water users."),
    "snwp_second_stage": dict(year=1982, site=[36.060, -114.830], sprite="pumps", cost_ipc=12000, local_share=0.4, boost=0.003, months=36, needs=dict(projects=["snwp_first_stage"]), short="Second stage"),
    "river_mountains_wtf": dict(year=2002, site=[36.062, -114.922], sprite="treatment", cost_ipc=8000, local_share=0.5, boost=0.002, months=30, gives=dict(amenity=0), needs=dict(projects=["snwp_second_stage"]), short="River Mountains"),
    "lake_mead_intake_3": dict(year=2015, site=[36.070, -114.800], sprite="pumps", on_water=True, boost=0.002, months=72, gives=dict(amenity=0), needs=dict(projects=["snwp_first_stage"], flags=["third_straw"]), short="Third straw",
                               real_note="Recorded cost: $817 million, paid by the water authority."),
    "low_lake_level_pumping_station": dict(year=2022, site=[36.075, -114.810], sprite="pumps", on_water=True, boost=0.001, months=60, gives=dict(amenity=0), needs=dict(projects=["lake_mead_intake_3"]), short="Low-lake pumps",
                                           real_note="Recorded cost: $522 million, paid by the water authority."),
    "rural_groundwater_pipeline": dict(year=None, alt=True, name="Pipeline to the rural valleys", kind="water", why="Water from 300 miles north, so growth does not depend on Lake Mead alone. Rural Nevada fought it for thirty years.",
                                       site=[36.3600, -115.0600], sprite="pumps", cost_ipc=300000, boost=0, months=180, gives=dict(amenity=0), needs=dict(flags=["pipeline"], year=2020), short="Rural pipeline"),
    "regional_flood_control_district": dict(year=1990, streams=["Duck Creek", "Upper Las Vegas Wash", "Las Vegas Wash"], cost_ipc=20000, local_share=0.4, boost=0.002, months=60, gives=dict(flood_cap=2.0), needs=dict(flags=["flood_district"], techs=["flood_control"]), short="Flood district"),
    "las_vegas_wash_weirs": dict(year=2019, streams=["Las Vegas Wash"], cost_ipc=3000, local_share=0.3, boost=0.0005, months=120, gives=dict(flood_cap=0.4), needs=dict(techs=["flood_control"], year=2000), short="Wash weirs"),

    # highways, freeways, bridges
    "arrowhead_trail": dict(year=1925, arterials=["North Las Vegas Boulevard"], within=[0, 20], road_level=3, local_share=0.04, boost=0.002, months=24, needs=dict(techs=["automobile"]), short="Arrowhead Trail"),
    "us_91_los_angeles_highway": dict(year=1926, arterials=["South Las Vegas Boulevard"], within=[0, 24], road_level=4, local_share=0.01, boost=0.004, months=18, gives=dict(flags=["highway91"]), needs=dict(techs=["automobile"]), short="Highway 91"),
    "boulder_highway": dict(year=1931, arterials=["Boulder Highway"], road_level=4, local_share=0.01, boost=0.002, months=18, needs=dict(techs=["automobile"]), short="Boulder Highway"),
    "us_95_tonopah_highway": dict(year=1940, routes=["US 95"], sector=[150, 300], road_level=4, local_share=0.01, boost=0.001, months=36, needs=dict(techs=["highways"]), short="Tonopah Highway"),
    "interstate_15": dict(year=1973, routes=["I 15"], local_share=0.06, boost=0.006, months=24, needs=dict(techs=["freeways"]), short="I-15"),
    "oran_gragson_expressway": dict(year=1975, routes=["US 95"], sector=[150, 300], local_share=0.08, boost=0.004, months=48, needs=dict(techs=["freeways"]), short="Gragson Expressway"),
    "interstate_515": dict(year=1990, routes=["US 95", "US 93", "I 11", "I 215"], sector=[0, 90], within=[0, 26], boost=0.004, months=60, needs=dict(techs=["freeways"]), short="I-515"),
    "spaghetti_bowl": dict(year=2000, site=[36.174119, -115.155644], sprite="bridge", overlay=True, local_share=0.2, boost=0.002, months=36, needs=dict(projects=["interstate_15"]), short="Spaghetti Bowl",
                           real_note="Recorded cost: $92 million for the 1997-2000 rebuild of the interchange."),
    "las_vegas_beltway": dict(year=2003, routes=["CC 215", "I 215"], loop=True, local_share=0.4, boost=0.005, months=120, needs=dict(techs=["freeways"], flags=["beltway_funded"]), short="The Beltway",
                              real_note="Reported cost: about $900 million for the county's beltway programme (sources disagree)."),
    "summerlin_parkway": dict(year=1990, site=[36.1830, -115.2900], sprite="bridge", overlay=True, local_share=0.3, boost=0.001, months=30, needs=dict(techs=["freeways"]), short="Summerlin Pkwy",
                              real_note="Recorded cost: $22 million for the six-lane parkway."),
    "desert_inn_superarterial": dict(year=1996, site=[36.1295, -115.1660], sprite="bridge", overlay=True, local_share=0.5, boost=0.001, months=24, needs=dict(techs=["freeways"]), short="Desert Inn arterial",
                                     real_note="Recorded cost: $92 million, from a hotel room tax and federal funds."),
    "project_neon": dict(year=2019, routes=["I 15"], within=[0, 8], road_level=6, local_share=0.2, boost=0.002, months=42, needs=dict(techs=["wide_freeways"], projects=["interstate_15"]), short="Project Neon",
                         real_note="Recorded cost: about $1 billion, the largest road job in Nevada's history."),
    "interstate_11_boulder_city_bypass": dict(year=2018, routes=["I 11"], sector=[0, 90], within=[26, 62], local_share=0.1, boost=0.001, months=36, needs=dict(techs=["freeways"]), short="Boulder bypass",
                                              real_note="Recorded cost: $318 million for 15 miles, mostly federal money."),
    "hoover_dam_bypass_bridge": dict(year=2010, site=[36.0125, -114.74139], sprite="bridge", on_water=True, local_share=0.05, boost=0.001, months=60, needs=dict(techs=["freeways"], projects=["hoover_dam"]), short="Dam bypass bridge",
                                     real_note="Recorded cost: $240 million for the bypass, $114 million of it the bridge."),
    "airport_connector_tunnel": dict(year=1994, site=[36.0745, -115.1385], sprite="bridge", overlay=True, cost_ipc=2000, boost=0.001, months=30, needs=dict(projects=["mccarran_2000_expansion"]), short="Airport tunnel"),

    # air
    "anderson_rockwell_field": private(1920, "A private landing field; no cost was found.", site=[36.142, -115.149], sprite="airport", overlay=True, boost=0.0005, gives=dict(amenity=0), needs=dict(techs=["automobile"]), short="Anderson Field"),
    "western_air_express_field_nellis": private(1929, "No purchase price or construction cost was found.", site=[36.2492, -114.9961], sprite="airport", boost=0.001, gives=dict(amenity=0, nuisance=0.1, flags=["airfield"]), needs=dict(techs=["automobile"]), short="Air Express field"),
    "north_las_vegas_airport": private(1941, "A private field; no cost was found.", site=[36.21056, -115.19444], sprite="airport", boost=0.0005, gives=dict(amenity=0), needs=dict(techs=["automobile"]), short="Sky Haven"),
    "alamo_field_mccarran": dict(year=1948, site=[36.0800, -115.15222], sprite="airport", cost_ipc=1500, boost=0.006, months=12, gives=dict(amenity=0, nuisance=0.15), needs=dict(techs=["automobile"]), short="McCarran Field"),
    "mccarran_jet_terminal_1963": dict(year=1963, site=[36.0853, -115.1505], sprite="airport", cost_ipc=2500, boost=0.006, months=24, gives=dict(amenity=0, nuisance=0.2), needs=dict(projects=["alamo_field_mccarran"]), short="Jet terminal"),
    "henderson_executive_airport": dict(year=1970, site=[35.97278, -115.13444], sprite="airport", cost_ipc=300, local_share=0.3, boost=0.0003, months=12, gives=dict(amenity=0), needs=dict(techs=["automobile"]), short="Sky Harbor"),
    "mccarran_2000_expansion": dict(year=1987, site=[36.0830, -115.1480], sprite="airport", local_share=0.15, boost=0.004, months=36, gives=dict(amenity=0, nuisance=0.2), needs=dict(projects=["mccarran_jet_terminal_1963"]), short="McCarran 2000",
                                    real_note="Reported cost: about $300 million, paid mostly from airport revenue bonds."),
    "mccarran_d_gates": dict(year=1998, site=[36.0779, -115.1396], sprite="airport", cost_ipc=8000, local_share=0.3, boost=0.002, months=30, gives=dict(amenity=0), needs=dict(projects=["mccarran_2000_expansion"]), short="D Gates"),
    "mccarran_terminal_3": dict(year=2012, site=[36.0869, -115.1362], sprite="airport", local_share=0.15, boost=0.002, months=48, gives=dict(amenity=0), needs=dict(projects=["mccarran_d_gates"]), short="Terminal 3",
                                real_note="Recorded cost: $2.4 billion, paid mostly from airport revenue bonds."),
    "ivanpah_airport": dict(year=None, alt=True, site=[35.7200, -115.3300], sprite="airport", cost_ipc=150000, local_share=0.1, boost=0, months=96, gives=dict(amenity=0), needs=dict(year=2000, projects=["mccarran_2000_expansion"]), short="Ivanpah airport"),

    # getting about
    "citizens_area_transit": dict(year=1992, site=[36.1760, -115.1330], sprite="station", overlay=True, cost_ipc=2000, boost=0.002, months=18, needs=dict(year=1990), short="CAT buses", kind="transit"),
    "mgm_ballys_monorail_1995": private(1995, "Built by the resorts; no cost was found.", site=[36.1090, -115.1690], sprite="station", overlay=True, boost=0.0003, needs=dict(projects=["mgm_grand_1993"]), short="Resort monorail", kind="transit"),
    "las_vegas_monorail": private(2004, "Recorded cost: $650 million, from bonds backed only by fares.", months=36, site=[36.1250, -115.1600], sprite="station", overlay=True, boost=0.001, needs=dict(projects=["mgm_ballys_monorail_1995"]), short="Monorail", kind="transit"),
    "monorail_airport_extension": dict(year=None, alt=True, site=[36.0900, -115.1550], sprite="station", cost_ipc=15000, boost=0, months=48, needs=dict(flags=["monorail_public"]), short="Airport monorail"),
    "monorail_downtown_extension": dict(year=None, alt=True, site=[36.1650, -115.1500], sprite="station", cost_ipc=12000, boost=0, months=48, needs=dict(projects=["las_vegas_monorail"]), short="Downtown monorail",
                                        real_note="Proposed at about $400 million and never built."),
    "max_bus_rapid_transit": dict(year=2004, site=[36.2000, -115.1150], sprite="station", overlay=True, cost_ipc=800, boost=0.0005, months=18, needs=dict(projects=["citizens_area_transit"]), short="MAX bus line"),
    "the_deuce": dict(year=2005, site=[36.1190, -115.1720], sprite="station", overlay=True, cost_ipc=600, boost=0.0005, months=12, needs=dict(projects=["citizens_area_transit"]), short="The Deuce"),
    "sdx_bonneville_transit_center": dict(year=2010, site=[36.1657, -115.1488], sprite="station", overlay=True, cost_ipc=1500, boost=0.0005, months=18, needs=dict(projects=["citizens_area_transit"]), short="Bonneville center"),
    "vegas_loop": private(2021, "Recorded cost: about $53 million for the first tunnels, under a convention authority contract.", months=18, site=[36.1314, -115.1514], sprite="station", overlay=True, boost=0.0003, short="Vegas Loop", kind="transit"),
    "maryland_parkway_brt": dict(year=2026, site=[36.1200, -115.1370], sprite="station", overlay=True, local_share=0.4, boost=0.0005, months=30, needs=dict(flags=["brt"]), short="Maryland Pkwy BRT",
                                 real_note="Estimated cost: $335 million for bus rapid transit, the option chosen in 2019."),
    "light_rail_plans": dict(year=None, alt=True, name="Light rail from the airport to downtown", arterials=["South Las Vegas Boulevard"], within=[0, 14], kind="transit", cost_ipc=60000, local_share=0.5, boost=0, months=60,
                             gives=dict(flags=["strip_rail"]), needs=dict(flags=["public_strip_rail"], year=2004), short="Strip light rail"),

    # schools, hospitals, civic works
    "las_vegas_high_school": dict(year=1931, site=[36.16389, -115.13917], sprite="campus", overlay=True, local_share=0.1, boost=0.001, months=18, gives=dict(amenity=0.3), short="Las Vegas High",
                                  real_note="Reported cost: a $350,000 city bond issue passed in 1930."),
    "county_hospital_umc": dict(year=1931, site=[36.1596, -115.1674], sprite="medical", cost_ipc=25, boost=0.001, months=12, gives=dict(amenity=0.2), short="County hospital"),
    "federal_building_1933": private(1933, "Built with federal money; no cost was found.", months=18, site=[36.172823, -115.141252], sprite="hall", overlay=True, boost=0.0005, short="Post Office"),
    "unlv": dict(year=1957, site=[36.10779, -115.14376], sprite="campus", cost_ipc=400, local_share=0.5, boost=0.003, months=18, gives=dict(amenity=0.4, flags=["university"]), short="UNLV"),
    "sunrise_hospital": private(1958, "Built with private money; no cost was found.", site=[36.13265, -115.13548], sprite="medical", boost=0.001, gives=dict(amenity=0.2), short="Sunrise Hospital"),
    "springs_preserve": dict(year=2007, site=[36.1700, -115.1920], sprite="park", local_share=0.3, boost=0.0005, months=36, gives=dict(amenity=0.6), short="Springs Preserve",
                             real_note="Reported cost: $250 million."),
    "lou_ruvo_center": private(2010, "Estimated cost: $100 million, mostly donated.", months=36, site=[36.1673611, -115.1545833], sprite="medical", overlay=True, boost=0.0005, short="Ruvo Center"),
    "smith_center": dict(year=2012, site=[36.16861, -115.15222], sprite="theater", overlay=True, local_share=0.3, boost=0.001, months=36, gives=dict(amenity=0.4), short="Smith Center",
                         real_note="Recorded cost: $470 million, from a car-rental fee and private gifts."),

    # halls and arenas
    "las_vegas_convention_center": dict(year=1959, site=[36.1314, -115.1514], sprite="convention", local_share=0.3, boost=0.005, months=24, gives=dict(jobs_share=0.01, flags=["convention"]), needs=dict(flags=["room_tax"]), short="Convention Center",
                                        real_note="Reported cost: $5.4 million, raised from a new tax on hotel rooms."),
    "sam_boyd_stadium": dict(year=1971, site=[36.086, -115.017], sprite="stadium", local_share=0.5, boost=0.0005, months=18, short="Las Vegas Stadium", real_note="Recorded cost: $3.5 million."),
    "cashman_field": dict(year=1983, site=[36.179667, -115.129972], sprite="ballpark", local_share=0.4, boost=0.0005, months=18, short="Cashman Field", real_note="Recorded cost: $26 million."),
    "thomas_mack_center": dict(year=1983, site=[36.105, -115.14417], sprite="arena", local_share=0.4, boost=0.001, months=24, needs=dict(projects=["unlv"]), short="Thomas & Mack", real_note="Recorded cost: $30 million."),
    "las_vegas_motor_speedway": private(1996, "Recorded cost: $72 million, private.", months=18, site=[36.27134, -115.01112], sprite="stadium", boost=0.001, gives=dict(nuisance=0.15), short="Speedway"),
    "lvcc_south_hall": dict(year=2002, site=[36.1285, -115.1500], sprite="convention", local_share=0.3, boost=0.001, months=30, needs=dict(projects=["las_vegas_convention_center"]), short="South Hall", real_note="Recorded cost: $150 million, from room tax."),
    "t_mobile_arena": private(2016, "Recorded cost: $375 million, private.", months=24, site=[36.10278, -115.17833], sprite="arena", overlay=True, boost=0.001, gives=dict(amenity=0.2), short="T-Mobile Arena"),
    "las_vegas_ballpark": private(2019, "Recorded cost: $150 million.", months=18, site=[36.152278, -115.329417], sprite="ballpark", boost=0.0003, needs=dict(projects=["summerlin"]), short="Summerlin ballpark"),
    "allegiant_stadium": dict(year=2020, site=[36.09056, -115.18389], sprite="dome", local_share=0.39, boost=0.002, months=36, gives=dict(amenity=0.2), needs=dict(flags=["raiders"]), short="Allegiant Stadium",
                              real_note="Recorded cost: $1.9 billion, $750 million of it from the hotel room tax."),
    "lvcc_west_hall": dict(year=2021, site=[36.1345, -115.1585], sprite="convention", local_share=0.4, boost=0.001, months=36, needs=dict(projects=["lvcc_south_hall"]), short="West Hall", real_note="Announced cost: $890 million, from room tax bonds."),
    "sphere": private(2023, "Recorded cost: $2.3 billion, private.", months=48, site=[36.12111, -115.16194], sprite="dome", overlay=True, boost=0.001, short="Sphere"),
    "athletics_ballpark": dict(year=2028, name="Athletics ballpark (under construction)", site=[36.09972, -115.17139], sprite="ballpark", overlay=True, cost_ipc=28000, local_share=0.2, boost=0.0005, months=36, needs=dict(flags=["ballpark_deal"]), short="A's ballpark"),
    "downtown_arena_schemes": dict(year=None, alt=True, site=[36.1690, -115.1510], sprite="arena", overlay=True, local_share=0.5, boost=0, months=36, gives=dict(amenity=0.3), needs=dict(year=2012), short="Downtown arena",
                                   real_note="Proposed at about $400 million and never built."),

    # downtown and the Strip
    "hotel_nevada_golden_gate": private(1906, site=[36.17139, -115.14639], sprite="hotel", overlay=True, boost=0.0005, short="Hotel Nevada"),
    "apache_hotel": private(1932, site=[36.1716, -115.14425], sprite="hotel", overlay=True, boost=0.001, needs=dict(flags=["gaming"]), short="Apache Hotel"),
    "el_cortez": resort(1941, 36.169369, -115.138628, "Recorded cost: $245,000, private.", "El Cortez", needs=(), months=12),
    "el_rancho_vegas": resort(1941, 36.14139, -115.16056, PRIVATE, "El Rancho Vegas", boost=0.002, months=12),
    "hotel_last_frontier": resort(1942, 36.12944, -115.16833, PRIVATE, "Last Frontier", boost=0.001, months=12),
    "flamingo": resort(1946, 36.11611, -115.17056, "Recorded cost: $6 million, up from a $1 million plan.", "Flamingo", boost=0.002, color="#e88fa0", roof="#a8456a"),
    "desert_inn": resort(1950, 36.12861, -115.16639, "Recorded cost: $6.5 million, private.", "Desert Inn", boost=0.002, color="#cdb48a"),
    "sahara": resort(1952, 36.14222, -115.15639, "Recorded cost: $5 million, private.", "Sahara", color="#e0c070"),
    "sands": resort(1952, 36.12139, -115.16889, "Recorded cost: $5.5 million, private.", "Sands", color="#d8a878"),
    "riviera": resort(1955, 36.135, -115.162, "Recorded cost: $8.5 million, private.", "Riviera", color="#c8d0d8", roof="#506080"),
    "dunes": resort(1955, 36.11306, -115.17639, PRIVATE, "Dunes", color="#d8c090"),
    "moulin_rouge": resort(1955, 36.17833, -115.15361, "Recorded cost: $3.5 million, private.", "Moulin Rouge", needs=(), boost=0.0005, color="#c0605a", months=12),
    "tropicana": resort(1957, 36.09972, -115.17139, "Recorded cost: $15 million, private.", "Tropicana", color="#78b090"),
    "stardust": resort(1958, 36.13361, -115.16583, PRIVATE, "Stardust", color="#8890c8", roof="#404878"),
    "caesars_palace": resort(1966, 36.11778, -115.175, "Recorded cost: $24 million, private.", "Caesars Palace", boost=0.002, color="#e8e0cc", roof="#b0a080", jobs=0.008),
    "circus_circus": resort(1968, 36.13694, -115.16333, "Recorded cost: $15 million, private.", "Circus Circus", color="#e07088", roof="#f0e0e0"),
    "international_hotel": resort(1969, 36.13556, -115.1525, "Reported cost: $60 million, private (sources disagree).", "International", boost=0.002, needs=JET, jobs=0.008),
    "mgm_grand_1973": resort(1973, 36.11389, -115.16944, "Recorded cost: $106 million, private.", "MGM Grand (1973)", boost=0.002, needs=JET, jobs=0.01, color="#c8a878"),
    "mirage": resort(1989, 36.12111, -115.17528, "Recorded cost: $630 million, private.", "Mirage", boost=0.004, needs=MEGA, jobs=0.012, color="#e8d8b0", months=36),
    "excalibur": resort(1990, 36.09889, -115.17556, "Recorded cost: $290 million, private.", "Excalibur", boost=0.002, needs=MEGA, color="#e0d8d0", roof="#c04040"),
    "luxor": resort(1993, 36.0956, -115.1758, "Recorded cost: $375 million, private.", "Luxor", boost=0.002, needs=MEGA, color="#484040", roof="#282020"),
    "treasure_island": resort(1993, 36.12472, -115.17194, "Recorded cost: $430 million, private.", "Treasure Island", boost=0.002, needs=MEGA, color="#c89870"),
    "mgm_grand_1993": resort(1993, 36.1022, -115.1695, "Recorded cost: $1 billion with its theme park, private.", "MGM Grand", boost=0.004, needs=MEGA, jobs=0.015, color="#60a080", roof="#306048", months=30),
    "stratosphere": dict(year=1996, auto=True, months=48, site=[36.147386, -115.155389], sprite="tower", sprite_opts=dict(color="#c8c8d0", height=54, crown="beacon", glass="#e8d8d0"), overlay=True, boost=0.001, short="Stratosphere",
                         gives=dict(amenity=0.1, jobs_share=0.005), needs=dict(year=1992, flags=["gaming"], projects=list(MEGA)), real_note="Recorded cost: $550 million, private."),
    "bellagio": resort(1998, 36.11306, -115.17639, "Recorded cost: $1.6 billion, then the most expensive resort ever built.", "Bellagio", boost=0.004, needs=MEGA, jobs=0.012, color="#e0c8a0", months=36),
    "venetian": resort(1999, 36.12139, -115.16889, "Recorded cost: $1.5 billion, private.", "Venetian", boost=0.003, needs=MEGA, jobs=0.012, color="#e0b898", months=30),
    "mandalay_bay": resort(1999, 36.09167, -115.17472, "Recorded cost: $950 million, private.", "Mandalay Bay", boost=0.002, needs=MEGA, jobs=0.008, color="#d8b060"),
    "wynn_las_vegas": resort(2005, 36.12861, -115.16639, "Recorded cost: $2.7 billion, private.", "Wynn", boost=0.003, needs=MEGA, jobs=0.01, color="#a86848", months=36),
    "citycenter": resort(2009, 36.107725, -115.17574, "Recorded cost: about $8.5 billion, private.", "CityCenter", boost=0.002, needs=MEGA, jobs=0.012, color="#a8b8c8", roof="#687888", months=42),
    "cosmopolitan": resort(2010, 36.1100, -115.1753, "Recorded cost: $3.9 billion, private.", "Cosmopolitan", boost=0.001, needs=MEGA, color="#788898", months=36),
    "resorts_world": resort(2021, 36.13389, -115.16778, "Recorded cost: $4.3 billion, private.", "Resorts World", boost=0.001, needs=MEGA, color="#b84848", months=36),
    "fontainebleau": resort(2023, 36.1375, -115.15889, "Recorded cost: $3.7 billion, private.", "Fontainebleau", boost=0.001, needs=MEGA, color="#6888b0", months=36),
    "welcome_sign": dict(year=1959, site=[36.082056, -115.17278], sprite="monument", local_share=1.0, boost=0.0005, months=6, needs=dict(projects=["us_91_los_angeles_highway"]), short="Welcome sign", real_note="Recorded cost: $4,000."),
    "fremont_street_experience": dict(year=1995, site=[36.17083, -115.14417], sprite="theater", sprite_opts=dict(color="#c060a0"), overlay=True, local_share=0.4, boost=0.001, months=24, gives=dict(amenity=0.3), needs=dict(flags=["fremont"]), short="Fremont Street",
                                      real_note="Reported cost: about $70 million for the canopy."),
    "xanadu_1975": dict(year=None, alt=True, site=[36.09889, -115.17556], sprite="hotel", cost_ipc=3000, boost=0, months=36, gives=dict(jobs_share=0.01), needs=dict(year=1975, projects=["snwp_first_stage"]), short="Xanadu",
                        real_note="Proposed at about $150 million; it fell through."),
    "moon_resort": dict(year=None, alt=True, site=[36.1150, -115.1500], sprite="dome", cost_ipc=15000, boost=0, months=60, gives=dict(amenity=0.3), needs=dict(year=2002), short="Moon resort",
                        real_note="Proposed at about $5 billion and never built."),
    "crown_las_vegas": dict(year=None, alt=True, site=[36.1405, -115.1585], sprite="tower", sprite_opts=dict(color="#a8b0c0", height=58, crown="slant", glass="#d0e0f0"), overlay=True, cost_ipc=12000, boost=0, months=48, needs=dict(year=2007), short="Crown tower",
                            real_note="Proposed at about $5 billion and never built."),

    # neighbourhoods
    "huntridge": private(1944, "Built by private developers with wartime housing credit; no cost was found.", months=36, site=[36.1581139, -115.1362694], sprite="theater", overlay=True, boost=0.0005, gives=dict(amenity=0.2), short="Huntridge"),
    "paradise_palms": private(1960, "A private tract; no cost was found.", site=[36.13015, -115.1231], sprite="park", boost=0.0005, gives=dict(amenity=0.3), short="Paradise Palms"),
    "green_valley": private(1978, "A private master-planned community; no cost was found.", site=[36.04, -115.08], sprite="park", boost=0.002, gives=dict(amenity=0.4), needs=dict(projects=["snwp_first_stage"]), short="Green Valley"),
    "sun_city_summerlin": private(1989, "A private retirement community; no cost was found.", site=[36.21, -115.295], sprite="park", boost=0.001, gives=dict(amenity=0.3), needs=dict(projects=["snwp_second_stage"]), short="Sun City"),
    "summerlin": private(1990, "A private master-planned community; no cost was found.", site=[36.183, -115.333], sprite="park", boost=0.003, gives=dict(amenity=0.5), needs=dict(projects=["snwp_second_stage"]), short="Summerlin"),
}

NAME = {
    "splasl_railroad_southwest": "Salt Lake Route: line to Los Angeles", "splasl_railroad_northeast": "Salt Lake Route: line to Salt Lake City",
    "us_91_los_angeles_highway": "US 91, the Los Angeles Highway", "us_95_tonopah_highway": "Tonopah Highway (US 95)",
    "interstate_15": "Interstate 15", "snwp_first_stage": "Southern Nevada Water Project", "snwp_second_stage": "Water Project, second stage",
    "lake_mead_intake_3": "Lake Mead Intake No. 3", "regional_flood_control_district": "Valley flood control system",
    "alamo_field_mccarran": "McCarran Field", "mccarran_jet_terminal_1963": "McCarran jet terminal", "mccarran_2000_expansion": "McCarran 2000",
    "maryland_parkway_brt": "Maryland Parkway rapid bus", "unlv": "Nevada Southern (UNLV)", "athletics_ballpark": "Athletics ballpark (under construction)",
    "western_air_express_field_nellis": "Western Air Express field (later Nellis)",
}

# ------------------------------------------------------------------ events
# Options are [the real choice] + the researched alternatives, in order.
D = {
    "clark_townsite_auction_1905": [dict(hint="The depot, the water and the railroad's backing."),
                                    dict(hint="Cheaper lots, but the trains stop on the other side.", effects=dict(money=0.02, growth=-0.01, months=120)),
                                    dict(hint="Two half-towns, two sets of everything.", effects=dict(revenue=-0.1, growth=-0.003, months=120))],
    "block_16_liquor_district_1906": [dict(hint="Trouble kept to one block, and fees from it."),
                                      dict(hint="More licence money, and families think twice.", effects=dict(revenue=0.08, growth=-0.002, months=120)),
                                      dict(hint="A quiet town that railroad men leave on payday.", effects=dict(revenue=-0.1, growth=-0.003, months=120))],
    "clark_county_created_1909": [dict(hint="A courthouse, its payroll and a say at the legislature.", effects=dict(money=-0.02)),
                                  dict(hint="Pioche will not give up the seat.", effects=dict(growth=-0.002, months=180)),
                                  dict(hint="Nothing to pay, nothing gained.", effects=dict(growth=-0.003, months=180))],
    "city_incorporated_1911": [dict(hint="The city can tax, license and build."),
                               dict(hint="No city taxes, and no city works.", effects=dict(revenue=-0.15, growth=-0.002, months=240)),
                               dict(hint="Wait a few years.", effects=dict(revenue=-0.1, months=96))],
    "shopmen_strike_1922": [dict(hint="The town stands by its voters. The railroad remembers."),
                            dict(hint="The railroad is pleased; the neighbours are not.", effects=dict(revenue=-0.05, growth=-0.001, months=60)),
                            dict(hint="Both sides are annoyed.", effects=dict(revenue=-0.02, months=36))],
    "first_gaming_licences_1931": [dict(hint="Fremont Street's clubs pay for their licences. Casinos can come.", effects=dict(flag="gaming", money=0.01)),
                                   dict(hint="No casinos at all: no Strip, no resorts.", alt=True, effects=dict(revenue=-0.15, growth=-0.004, months=360)),
                                   dict(hint="Quick fees, and dice next door to the school.", effects=dict(flag="gaming", money=0.02, growth=-0.0015, months=240))],
    "block_16_closed_1942": [dict(hint="The Army keeps sending its men into town."),
                             dict(hint="Off limits to thousands of paydays.", effects=dict(revenue=-0.2, growth=-0.004, months=36)),
                             dict(hint="The Army is not fooled for long.", effects=dict(revenue=-0.05, growth=-0.001, months=24))],
    "water_district_created_1947": [dict(hint="Public water, and a road to Lake Mead.", effects=dict(flag="public_water")),
                                    dict(hint="The railroad will not expand. Taps run low.", effects=dict(growth=-0.003, months=240)),
                                    dict(hint="A thousand straws in one aquifer.", effects=dict(money=0.005, growth=-0.002, months=300))],
    "strip_annexation_fight_1950": [dict(label="Try to annex it, and lose: the county makes the Strip the towns of Paradise and Winchester", hint="The Strip stays in the county, outside your tax roll."),
                                    dict(hint="The casino taxes are yours. The resorts will fight, and may build less.", alt=True, effects=dict(revenue=0.12, growth=-0.0008, months=600, money=-0.02)),
                                    dict(hint="A smaller share, peacefully.", effects=dict(revenue=0.04, months=600, money=-0.005))],
    "gaming_control_board_1955": [dict(hint="Washington stays out."),
                                  dict(hint="Easy money, and a reputation to match.", effects=dict(revenue=0.03, growth=-0.002, months=180)),
                                  dict(hint="Federal inspectors in every count room.", effects=dict(revenue=-0.08, growth=-0.002, months=180))],
    "convention_center_1959": [dict(hint="Hotel guests pay for the hall that fills the hotels.", effects=dict(flag="room_tax")),
                               dict(hint="Empty rooms from Monday to Thursday.", effects=dict(growth=-0.002, months=180)),
                               dict(hint="Good for downtown, a long ride from the Strip.", effects=dict(flag="room_tax", money=-0.01, growth=-0.0005, months=180))],
    "moulin_rouge_agreement_1960": [dict(hint="The doors open before anyone has to march.", effects=dict(flag="integrated")),
                                    dict(hint="The pictures go round the world.", effects=dict(revenue=-0.1, growth=-0.004, months=60)),
                                    dict(hint="Nobody is satisfied.", effects=dict(revenue=-0.04, growth=-0.0015, months=60))],
    "corporate_gaming_acts_1967": [dict(hint="Hotel chains and Wall Street money arrive."),
                                   dict(hint="Only those who can raise cash privately may build.", effects=dict(growth=-0.003, months=360)),
                                   dict(hint="Some capital, not all of it.", effects=dict(growth=-0.001, months=360))],
    "southern_nevada_water_project_1971": [dict(hint="Pipes, pumps and a tunnel to the lake.", effects=dict(flag="lake_mead_line")),
                                           dict(hint="The valley stops where the wells stop.", alt=True, effects=dict(growth=-0.01, months=300)),
                                           dict(hint="The ground sinks and the wells go on dropping.", effects=dict(money=-0.01, growth=-0.006, months=300))],
    "sixth_grade_centers_1972": [dict(label="Sixth-grade centres on the Westside, with busing both ways", hint="Black children carry most of the busing."),
                                 dict(hint="Fairer, and costlier to run.", effects=dict(money=-0.005)),
                                 dict(hint="Years in court.", effects=dict(money=-0.003, growth=-0.0005, months=60))],
    "consolidation_struck_down_1976": [dict(hint="The patchwork stays."),
                                       dict(hint="One government, after another court fight.", alt=True, effects=dict(money=-0.01, revenue=0.03, months=480)),
                                       dict(hint="Merge what you can.", effects=dict(revenue=0.01, months=360))],
    "hilton_fire_and_retrofit_law_1981": [dict(hint="Costly for the hotels; visitors can sleep easy.", effects=dict(flag="retrofit")),
                                          dict(hint="The old towers stay as they are.", effects=dict(revenue=-0.04, growth=-0.002, months=60)),
                                          dict(hint="A patchwork of codes.", effects=dict(revenue=-0.02, growth=-0.001, months=60))],
    "flood_control_district_1985": [dict(hint="A quarter cent on every sale, for one system.", effects=dict(adopt="flood_control", flag="flood_district")),
                                    dict(hint="Every city its own ditch.", effects=dict(growth=-0.001, months=240)),
                                    dict(hint="Only the wet neighbourhoods pay.", effects=dict(flag="flood_district", money=-0.004, growth=-0.0005, months=120))],
    "snwa_formed_1991": [dict(hint="One authority, one bank of water.", effects=dict(flag="snwa")),
                         dict(hint="The first agency to run dry stops the permits.", effects=dict(growth=-0.004, months=180)),
                         dict(hint="Carson City decides who grows.", effects=dict(growth=-0.001, months=180))],
    "fremont_street_experience_1995": [dict(hint="A canopy of lights over a street with no cars.", effects=dict(flag="fremont")),
                                       dict(hint="Downtown goes on slipping.", effects=dict(revenue=-0.01, months=180)),
                                       dict(hint="Flats and offices instead of a light show.", effects=dict(money=-0.005, growth=0.0003, months=180))],
    "county_builds_beltway_1996": [dict(hint="Cheap interim roads now, a freeway later.", effects=dict(flag="beltway_funded")),
                                   dict(hint="Free money, a decade late.", effects=dict(growth=-0.003, months=240)),
                                   dict(hint="Buses and rail instead of a ring road.", effects=dict(money=-0.01, growth=-0.002, months=240))],
    "public_land_act_1998": [dict(hint="Auctions fill the parks and water funds.", effects=dict(money=0.01)),
                             dict(hint="Swaps cut deal by deal.", effects=dict(money=-0.005)),
                             dict(hint="No more desert: land grows dear.", alt=True, effects=dict(growth=-0.004, months=360))],
    "yucca_mountain_2002": [dict(hint="Lawyers for twenty years.", effects=dict(money=-0.001)),
                            dict(hint="Federal cheques, and waste trucks on the freeway.", alt=True, effects=dict(money=0.03, revenue=0.04, growth=-0.001, months=240)),
                            dict(hint="Free of charge, and no thanks for it.", effects=dict(growth=-0.0015, months=240))],
    "drought_and_turf_rebates_2003": [dict(hint="Pay people to tear out their lawns.", effects=dict(money=-0.004, flag="xeriscape")),
                                      dict(hint="Bills soar.", effects=dict(money=0.004, growth=-0.001, months=96)),
                                      dict(hint="The building trade stops.", alt=True, effects=dict(growth=-0.012, revenue=-0.05, months=60))],
    "monorail_2004": [dict(hint="Fares alone must carry it."),
                      dict(hint="A public line airport to downtown can be funded now.", alt=True, effects=dict(flag="public_strip_rail")),
                      dict(hint="More lanes and more buses.", effects=dict(money=-0.01, growth=0.0005, months=120))],
    "third_intake_2015": [dict(label="Build a third intake at the bottom of the lake, and pumps to match", hint="Water even if Hoover Dam can send none downstream.", effects=dict(flag="third_straw")),
                          dict(hint="A bet on snow in the Rockies.", effects=dict(growth=-0.001, months=120)),
                          dict(hint="Rural water instead of a deeper straw.", effects=dict(flag="pipeline", growth=-0.0005, months=120))],
    "stadium_room_tax_2016": [dict(hint="The Raiders come, and visitors pay.", effects=dict(flag="raiders")),
                              dict(hint="The team may walk.", effects=dict(growth=-0.001, months=60)),
                              dict(hint="No stadium, no team.", effects=dict(growth=-0.001, months=60)),
                              dict(hint="Halls and buses instead.", effects=dict(money=0.005, growth=-0.0005, months=60))],
    "maryland_parkway_brt_2019": [dict(hint="Cheaper, and no new tax.", effects=dict(flag="brt")),
                                  dict(hint="The valley's first railway, and a tax to match.", alt=True, effects=dict(flag="public_strip_rail", revenue=-0.01, growth=0.0006, months=360)),
                                  dict(hint="Paint and new shelters.", effects=dict(growth=-0.0005, months=120))],
    "covid_shutdown_2020": [dict(hint="Seventy-eight dark days.", effects=dict(revenue=-0.05, months=6)),
                            dict(hint="Money keeps coming; so does the virus.", effects=dict(epidemic=0.004)),
                            dict(hint="Each house for itself.", effects=dict(epidemic=0.006, revenue=-0.03, months=12))],
    "groundwater_pipeline_dropped_2020": [dict(hint="Conservation and river deals."),
                                          dict(hint="About $15 billion of pipe, and water that is yours.", alt=True, effects=dict(flag="pipeline", revenue=-0.02, growth=0.001, months=360)),
                                          dict(hint="A smaller draw, dearly bought.", effects=dict(flag="pipeline", money=-0.02))],
    "monorail_bought_2020": [dict(hint="A bargain, for conventions.", effects=dict(money=-0.001)),
                             dict(hint="Scrap value.", effects=dict(money=0.0005)),
                             dict(hint="Public money to the airport at last.", alt=True, effects=dict(flag="monorail_public", money=-0.004))],
    "nonfunctional_grass_law_2021": [dict(hint="Ornamental lawns go by 2027."),
                                     dict(hint="Slower savings.", effects=dict(growth=-0.0005, months=120)),
                                     dict(hint="Residents are furious.", effects=dict(growth=-0.001, months=60))],
    "ballpark_public_money_2023": [dict(hint="Bonds and tax credits for a second team.", effects=dict(flag="ballpark_deal")),
                                   dict(hint="The team stays away.", effects=dict(money=0.001)),
                                   dict(hint="Ask the voters.", effects=dict(growth=-0.0002, months=36))],
    "colorado_river_rules_2026": [dict(hint="Take Washington to court.", effects=dict(money=-0.0005)),
                                  dict(hint="Live with the cuts.", effects=dict(growth=-0.0005, months=60)),
                                  dict(hint="Another round of talks.")],
}

# Things that happen whatever you do. flood= is the storm's weight in the game's flood model,
# in inches of three-day rain. The busts change tax receipts only: the real curve already holds
# what they did to the population.
FX = {
    "meadow_valley_wash_flood_1910": dict(revenue=-0.15, months=8),
    "hoover_dam_construction_begins_1931": dict(revenue=0.15, months=60),  # the construction payroll carries the town through the Depression
    "influenza_1918": dict(epidemic=0.015),
    "hotel_overbuilding_slump_1955": dict(revenue=-0.05, months=18),
    "july_1975_flash_flood": dict(flood=9),
    "early_1980s_slump": dict(revenue=-0.06, months=24),
    "floods_1984": dict(flood=9.5),
    "july_1999_flood": dict(flood=9.5),
    "september_11_slowdown_2001": dict(revenue=-0.05, months=12),
    "housing_crash_2008": dict(revenue=-0.12, months=48),
}

# Decisions arrive while they can still be acted on.
MOVE = {
    "convention_center_1959": (1955, 6), "southern_nevada_water_project_1971": (1966, 1), "county_builds_beltway_1996": (1992, 6),
    "fremont_street_experience_1995": (1993, 1), "third_intake_2015": (2008, 1), "ballpark_public_money_2023": (2023, 6),
}
BIG = {"hoover_dam_construction_begins_1931", "gambling_and_divorce_laws_1931", "basic_magnesium_1941", "flamingo_1946", "nevada_test_site_1951",
       "mgm_grand_fire_1980", "mirage_1989", "housing_crash_2008"}

# A calibration term, not a researched event. The national rules reward a town with no floods and
# little traffic by about a third of a percent a year, and a desert valley has both, so without
# this the replay ran 19% above the real city by 2026. It lasts past the end of the record.
EXTRA_EVENTS = [
    dict(id="desert_living", year=1905, month=6, title="A town in the desert", category="environment", kind="world",
         text="Summer pushes past 110 degrees, water is scarce and everything comes in by rail. Some who step off the train take the next one out.",
         effects=dict(growth=-0.0015, months=1500)),
]

# ------------------------------------------------------------------ the rest of the pack
# Years the real city got each technology. Electricity and telephone (1906), the dam power (1937)
# and the flood district (1985) are researched. Most others are approximate, and several are
# moved to when the county reaches the national rules' population floor.
REAL_ADOPTION = dict(
    roads2=1905.5, railroad=1905.5, telegraph=1905.5, telephone=1907, public_health=1912, paving=1915, automobile=1916, highways=1926,
    waterworks=1930, sewers=1932, electric_light=1933, ac_commercial=1937, zoning=1947, ac_home=1953, steel_frame=1955, airport=1958,
    freeways=1971, interstate=1972, flood_control=1987, jet_airport=1989, floodplain_rules=1988, internet=1996, wide_freeways=2015.5,
    electric_light_note="a private company lit the town from 1906; the game asks 10,000 people first",
    waterworks_note="the railroad's company piped spring water from 1905; dated to the national rules' population floor",
    airport_note="McCarran Field opened in 1948; the game asks 100,000 people for this technology",
    jet_airport_note="jets reached McCarran in the early 1960s; the game asks 600,000 people",
    zoning_note="an approximate year; the research did not date the first ordinance",
)
FLAG_NAMES = dict(gaming="Needs casino licences (a decision in 1931)", dam="Needs Boulder Dam", public_water="Needs a public water district (1947)",
                  lake_mead_line="Needs the valley to choose Lake Mead water (1960s)", third_straw="Needs the third intake approved",
                  pipeline="Needs the rural pipeline chosen", flood_district="Needs the valley flood district (1985)", beltway_funded="Needs the county to fund a beltway (1990s)",
                  room_tax="Needs a hotel room tax for a convention hall", fremont="Needs public money for Fremont Street", raiders="Needs the stadium room tax (2016)",
                  brt="Needs the rapid bus chosen (2019)", ballpark_deal="Needs the 2023 ballpark deal", public_strip_rail="Needs a public rail line chosen (2004 or 2019)",
                  monorail_public="Needs the monorail extended with public money (2020)")
HIGHWAY_ROUTES = ["I 15", "US 95", "US 93"]
SOURCES = [
    dict(what="History timeline, decisions and population series", name="Researched for this pack from {n_pages} cited pages; every event carries its own links in the pack file", url="", licence="Facts; see each source"),
    dict(what="Project dates, lengths and recorded costs", name="Researched for this pack; each project carries its own links. Where no usable cost was on record the price is a game estimate.", url="", licence="Facts; see each source"),
    dict(what="Years the real city adopted each technology", name="Most are approximate dates set for the game, several moved to when the county reaches the national rules' population floor (electricity, waterworks, airport, jets, freeways). Zoning's year is not sourced.", url="", licence="Mixed: see text"),
    dict(what="Population before 1910", name="The 1,500 residents at the founding are the game's estimate; no resident count for 1905-09 was found", url="", licence="Approximate"),
    dict(what="Landmark and project sites", name="Latitude and longitude from the research or placed by hand to the nearest half-mile tile. Water intakes, pipelines, proposed works and bus lines are marked approximately.", url="", licence="Approximate"),
]
DEMOGRAPHICS_NOTE = "Real figures are the census counts for the city of Las Vegas (Clark County where the city series has gaps). Much of the valley lives outside the city limits. Your city's mix is modelled: newcomers arrive in the proportions the census shows for the period."
