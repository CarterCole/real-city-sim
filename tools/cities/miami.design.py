"""Miami: the game's decisions about the researched facts.

The research files (research/miami_*.json) hold the sourced history. This file says which of
it is playable and how much it matters. These numbers are design, not history.

    python3 tools/curate.py miami                # writes tools/cities/miami.curated.json
    python3 tools/build_city.py miami --offline
    node tools/check_city.mjs miami
    node .claude/skills/verify-real-city-sim/verify.mjs history miami
    node .claude/skills/verify-real-city-sim/verify.mjs idle miami

Field reference: .claude/skills/add-city/references/design-file.md
"""

# ------------------------------------------------------------------ the yardstick
# The map is 64 miles square around downtown: Miami-Dade and nearly all of Broward, not Palm
# Beach. So the yardstick is the two counties together from 1920 (Broward was cut from Dade in
# 1915). Before that the county counts cover land far off the map, so the early points are
# estimates built on the counts that exist: about 300 residents at incorporation, 1,681 in the
# city in 1900 (more around the bay), and Dade's 11,933 in 1910.
BENCH = dict(
    points=[
        [1896.6, 300], [1897.5, 1200], [1900.5, 2500], [1910.3, 11933],
        [1920, 47888], [1930, 163049], [1940, 307533], [1950, 579017], [1960, 1268993], [1970, 1887892],
        [1980, 2643981], [1990, 3192582], [2000, 3876380], [2010, 4244501], [2020, 4646142],
        [2021, 4606319], [2022, 4700325], [2023, 4793552], [2024, 4825833], [2025, 4815346],
    ],
    note="Yardstick population: Miami-Dade and Broward counties together (U.S. Census) from 1920, which is what the map holds. Before 1920 the figures are estimates for the settlements around Biscayne Bay, built on the incorporation voter roll and the 1900 and 1910 counts.",
)
GOAL = ("Real Miami's best moment against the rest of the country was {peak_year}, when income per person in the metro stood at {peak_pct}% of the national figure. "
        "Its largest size on this map is {late_pop:,} people in {late_year}. Reach both and you have matched it. Pass them and you have built a Miami that never was.")
START = dict(funds=6000, pop=300,
             text="July 1896. Julia Tuttle gave Henry Flagler half her land to get his railroad to the Miami River, and the first train pulled in this April. About three hundred people, Black and white, live in tents and new frame buildings, and the men have just voted to make it a city.")

# ------------------------------------------------------------------ projects
# local_share is the part of a recorded cost the city and county themselves carried (design).
# cost_ipc is a game price where no usable cost is on record. Sites not in the research are
# approximate and are marked "approx".
P = {
    # ---------------- railroads
    "fec_railway_miami": dict(year=1896, rail=["N"], local_share=0.001, boost=0.012, months=1, short="Flagler's railway"),
    "fec_key_west_extension": dict(year=1912, rail=["SW"], local_share=0, boost=0.002, months=60, needs=dict(techs=["railroad"]), short="Overseas Railroad"),
    "fec_double_track_1925": dict(year=1926, site=[25.8350, -80.3000], sprite="station", local_share=0, boost=0.001, months=36, needs=dict(techs=["railroad"], pop=60000), short="Hialeah rail yard"),  # approx
    "seaboard_air_line_miami": dict(year=1927, rail=["NW"], boost=0.003, months=18, site=[25.7983, -80.2075], sprite="station", needs=dict(techs=["railroad"], pop=60000), short="Seaboard"),
    "amtrak_miami_station": dict(year=1978, site=[25.8497, -80.2581], sprite="station", local_share=0, boost=0, months=18, needs=dict(techs=["railroad"]), short="Amtrak station"),
    "brightline_miamicentral": dict(year=2018, site=[25.7775, -80.1958], sprite="station", overlay=True, local_share=0.02, boost=0.001, months=48, needs=dict(techs=["railroad"], pop=2400000), short="Brightline"),
    # ---------------- harbour
    "government_cut": dict(year=1905, site=[25.7631, -80.1323], sprite="port", local_share=0.03, cost_ipc=2500, boost=0.008, months=24, gives=dict(flags=["deepwater"], amenity=0, nuisance=0), needs=dict(flags=["harbor"]), short="Government Cut"),
    "miami_river_dredging": dict(year=1910, site=[25.7705, -80.1851], sprite="shipyard", cost_ipc=400, local_share=0.2, boost=0.002, months=24, needs=dict(pop=3000), short="River harbour"),
    "miami_city_docks": dict(year=1915, site=[25.7850, -80.1860], sprite="port", cost_ipc=800, local_share=0.3, boost=0.002, months=24, needs=dict(pop=8000, projects=["government_cut"]), short="City docks"),
    "port_everglades": dict(year=1928, site=[26.0860, -80.1153], sprite="port", local_share=0.05, boost=0.004, months=30, needs=dict(pop=60000), short="Port Everglades"),
    "dodge_island_seaport": dict(year=1964, site=[25.7742, -80.1711], sprite="port", cost_ipc=9000, local_share=0.4, boost=0.003, months=48, gives=dict(flags=["new_port"], amenity=0), needs=dict(projects=["government_cut"], flags=["dodge_island"]), short="Dodge Island port"),
    "portmiami_cruise_terminals": dict(year=1968, site=[25.7790, -80.1790], sprite="ship", local_share=0.1, cost_ipc=3000, boost=0.003, months=36, needs=dict(projects=["dodge_island_seaport"]), short="Cruise terminals"),
    "portmiami_deep_dredge": dict(year=2015, site=[25.7650, -80.1450], sprite="ship", on_water=True, local_share=0.5, boost=0.001, months=36, needs=dict(projects=["dodge_island_seaport"]), short="Deep Dredge"),
    "port_of_miami_tunnel": dict(year=2014, site=[25.7690, -80.1560], sprite="bridge", on_water=True, local_share=0.3, boost=0.001, months=48, needs=dict(projects=["dodge_island_seaport"], techs=["freeways"]), short="Port tunnel"),
    # ---------------- bridges and causeways
    "collins_bridge": dict(year=1913, site=[25.7892, -80.1891], sprite="bridge", on_water=True, local_share=0, boost=0.003, months=18, gives=dict(flags=["beach_road"]), needs=dict(flags=["beach_bridge"]), short="Collins Bridge"),
    "county_causeway_macarthur": dict(year=1920, arterials=["MacArthur Causeway"], site=[25.7777, -80.1642], sprite="bridge", on_water=True, road_level=3, local_share=0.2, boost=0.004, months=36, needs=dict(flags=["beach_road"], pop=15000), short="County Causeway"),
    "venetian_causeway": dict(year=1926, site=[25.7911, -80.1650], sprite="bridge", on_water=True, cost_ipc=1500, local_share=0.02, boost=0.001, months=24, needs=dict(flags=["beach_road"], pop=60000), short="Venetian Causeway"),
    "seventy_ninth_street_causeway": dict(year=1929, site=[25.8490, -80.1560], sprite="bridge", on_water=True, cost_ipc=2000, local_share=0.2, boost=0.001, months=24, needs=dict(pop=100000), short="79th Street Causeway"),
    "rickenbacker_causeway": dict(year=1947, arterials=["Rickenbacker Causeway"], site=[25.7336, -80.1625], sprite="bridge", on_water=True, road_level=3, local_share=0.4, boost=0.002, months=24, needs=dict(pop=250000), short="Rickenbacker Causeway"),
    "broad_causeway": dict(year=1951, site=[25.8907, -80.1767], sprite="bridge", on_water=True, cost_ipc=1500, local_share=0.05, boost=0.0005, months=24, needs=dict(pop=300000), short="Broad Causeway"),
    "julia_tuttle_causeway": dict(year=1960, routes=["I 195"], site=[25.8120, -80.1640], sprite="bridge", on_water=True, local_share=0.1, boost=0.002, months=24, needs=dict(techs=["highways"], pop=600000), short="Julia Tuttle Causeway"),
    "william_lehman_causeway": dict(year=1983, site=[25.9567, -80.1330], sprite="bridge", on_water=True, cost_ipc=2500, local_share=0.05, boost=0.0005, months=30, needs=dict(techs=["highways"], pop=1500000), short="Lehman Causeway"),
    "henry_kinney_tunnel": dict(year=1960, site=[26.1180, -80.1370], sprite="bridge", on_water=True, cost_ipc=2500, local_share=0.1, boost=0.0005, months=30, needs=dict(techs=["highways"], pop=600000), short="New River Tunnel"),
    # ---------------- roads before the expressways
    "dixie_highway": dict(year=1915, arterials=["Dixie Highway", "South Dixie Highway", "North Dixie Highway", "West Dixie Highway"], road_level=3, local_share=0.04, boost=0.004, months=36, needs=dict(techs=["roads2"], pop=8000), short="Dixie Highway"),
    "biscayne_boulevard": dict(year=1927, auto=True, arterials=["Biscayne Boulevard"], road_level=3, boost=0.001, months=30, needs=dict(year=1925), short="Biscayne Boulevard"),
    "tamiami_trail": dict(year=1928, arterials=["Southwest 8th Street"], road_level=4, local_share=0.02, boost=0.003, months=48, needs=dict(techs=["paving"], pop=30000), short="Tamiami Trail"),
    "krome_avenue": dict(year=1956, arterials=["Northwest 177th Avenue", "Southwest 177th Avenue"], road_level=4, local_share=0.1, boost=0.0005, months=30, needs=dict(techs=["highways"]), short="Krome Avenue"),
    # ---------------- expressways and toll roads
    "floridas_turnpike_1957": dict(year=1957, site=[25.9700, -80.2100], sprite="bridge", local_share=0.04, boost=0.003, months=36, needs=dict(techs=["highways"], pop=600000), short="Sunshine State Parkway"),  # approx
    "golden_glades_interchange": dict(year=1964, site=[25.9277, -80.2082], sprite="bridge", cost_ipc=3000, local_share=0.1, boost=0.001, months=36, needs=dict(techs=["freeways"]), short="Golden Glades"),
    "palmetto_expressway": dict(year=1961, routes=["SR 826", "SR 826 Toll"], local_share=0.2, boost=0.005, months=30, needs=dict(techs=["freeways"]), short="Palmetto"),
    "airport_expressway": dict(year=1961, routes=["SR 112 Toll"], local_share=0.25, boost=0.001, months=24, needs=dict(techs=["freeways"], projects=["miami_international_airport_1949"]), short="Airport Expressway"),
    "i_95_miami": dict(year=1964, routes=["I 95"], local_share=0.1, boost=0.006, months=48, needs=dict(techs=["freeways", "interstate"], flags=["interstate_route"]), short="I-95"),
    "dolphin_expressway": dict(year=1969, routes=["SR 836 Toll"], local_share=0.25, boost=0.003, months=48, needs=dict(techs=["freeways"]), short="Dolphin"),
    "i_395": dict(year=1971, site=[25.7870, -80.1950], sprite="bridge", overlay=True, cost_ipc=4000, local_share=0.1, boost=0.0005, months=36, needs=dict(techs=["freeways"], projects=["i_95_miami"]), short="I-395"),
    "don_shula_expressway": dict(year=1974, routes=["SR 874 Toll"], local_share=0.25, boost=0.002, months=30, needs=dict(techs=["tollways"]), short="Don Shula"),
    "homestead_extension_turnpike": dict(year=1974, site=[25.7600, -80.3850], sprite="bridge", cost_ipc=25000, local_share=0.02, boost=0.004, months=48, needs=dict(techs=["tollways"]), short="Homestead Extension"),  # approx
    "snapper_creek_expressway": dict(year=1980, routes=["SR 878 Toll"], local_share=0.25, boost=0.001, months=24, needs=dict(techs=["tollways"], projects=["don_shula_expressway"]), short="Snapper Creek"),
    "sawgrass_expressway": dict(year=1986, routes=["SR 869 Toll"], local_share=0.25, boost=0.002, months=30, needs=dict(techs=["tollways"]), short="Sawgrass"),
    "i_75_miami": dict(year=1989, routes=["I 75", "I 75 EXPR"], local_share=0.1, boost=0.004, months=72, needs=dict(techs=["freeways", "interstate"]), short="I-75"),
    "i_595": dict(year=1990, routes=["I 595", "I 595 EXPR"], local_share=0.1, boost=0.002, months=60, needs=dict(techs=["freeways"]), short="I-595"),
    "gratigny_parkway": dict(year=1992, routes=["SR 924 Toll"], local_share=0.25, boost=0.001, months=36, needs=dict(techs=["tollways"]), short="Gratigny"),
    "ninety_five_express": dict(year=2012, routes=["I 95 EXPR"], road_level=6, local_share=0.1, boost=0.001, months=36, needs=dict(techs=["wide_freeways"], projects=["i_95_miami"]), short="95 Express"),
    "palmetto_express_lanes": dict(year=2019, name="Palmetto express lanes", kind="freeway", why="Toll lanes added inside the county's most crowded road, from West Flagler Street to NW 154th Street.", routes=["SR 826", "SR 826 Toll"], road_level=6, cost_ipc=6000, local_share=0.1, boost=0.001, months=48, needs=dict(techs=["wide_freeways"], projects=["palmetto_expressway"]), short="Palmetto lanes"),
    "i_595_express_lanes": dict(year=2014, name="I-595 rebuild and express lanes", kind="freeway", why="Broward's main east-west road rebuilt with reversible toll lanes down the middle.", routes=["I 595", "I 595 EXPR"], road_level=6, cost_ipc=12000, local_share=0.1, boost=0.001, months=54, needs=dict(techs=["wide_freeways"], projects=["i_595"]), short="595 Express"),
    "dade_section_road_widening": dict(year=1975, name="Widen the Dade section-line roads", kind="freeway", why="The county turned the mile roads laid across old farmland into wide boulevards as the subdivisions reached them. A game project that stands for many separate county and state jobs.",
        arterials=["Southwest 88th Street", "Southwest 40th Street", "Southwest 24th Street", "Southwest 56th Street", "Southwest 72nd Street", "Southwest 152nd Street", "Southwest 87th Avenue", "Southwest 107th Avenue", "Southwest 117th Avenue", "Southwest 137th Avenue", "Northwest 87th Avenue", "Northwest 107th Avenue", "Okeechobee Road", "West Flagler Street", "Northwest 36th Street", "Northwest 103rd Street", "Northwest 27th Avenue", "Northwest 57th Avenue", "Southwest 127th Avenue", "Southwest 157th Avenue", "Southwest 67th Avenue", "Southwest 57th Avenue", "Southwest 104th Street", "Southwest 120th Street", "Southwest 184th Street", "Southwest 200th Street", "Northwest 7th Avenue", "Northwest 186th Street",
            "Northwest 199th Street", "Ives Dairy Road", "Northeast 163rd Street", "Northwest 183rd Street", "Northwest 119th Street", "Northwest 79th Street", "Northwest 74th Street", "Northwest 41st Street", "Northwest 25th Street", "Northwest 12th Street", "Northwest 72nd Avenue", "Southwest 312th Street", "Southwest 344th Street", "South Dixie Highway"],
        road_level=4, cost_ipc=20000, local_share=0.3, boost=0.001, months=96, needs=dict(techs=["highways"], pop=900000), short="Dade boulevards"),
    "broward_section_road_widening": dict(year=1985, name="Widen the Broward boulevards", kind="freeway", why="Broward's grid of six-lane boulevards was built out to the edge of the Everglades as the western towns filled. A game project that stands for many separate county and state jobs.",
        arterials=["Pines Boulevard", "Sheridan Street", "Stirling Road", "Griffin Road", "Miramar Parkway", "West Sunrise Boulevard", "West Broward Boulevard", "West Oakland Park Boulevard", "West Commercial Boulevard", "West McNab Road", "West Atlantic Boulevard", "North University Drive", "South University Drive", "State Road 7", "South State Road 7", "North Flamingo Road", "South Flamingo Road", "North Nob Hill Road", "North Pine Island Road", "North Hiatus Road", "Hollywood Boulevard", "West Hallandale Beach Boulevard", "Davie Road", "Davie Boulevard", "Weston Road", "Royal Palm Boulevard", "Southgate Boulevard", "Peters Road", "Rock Island Road", "West Prospect Road"],
        road_level=4, cost_ipc=20000, local_share=0.3, boost=0.001, months=96, needs=dict(techs=["highways"], pop=1800000), short="Broward boulevards"),
    "dolphin_widening": dict(year=2011, name="Dolphin widening and western extension", kind="tollway", why="More lanes on the county's main east-west road, and an extension west to NW 137th Avenue.", routes=["SR 836 Toll"], road_level=6, cost_ipc=8000, local_share=0.15, boost=0.001, months=48, needs=dict(techs=["wide_freeways"], projects=["dolphin_expressway"]), short="Dolphin widening"),
    "i_75_express_lanes": dict(year=2018, name="I-75 express lanes", kind="freeway", why="Toll lanes added up the middle of I-75 from the Palmetto into Broward.", routes=["I 75", "I 75 EXPR"], road_level=6, cost_ipc=12000, local_share=0.1, boost=0.001, months=48, needs=dict(techs=["wide_freeways"], projects=["i_75_miami"]), short="75 Express"),
    "kendall_parkway": dict(year=None, site=[25.6650, -80.4400], sprite="bridge", local_share=0.3, boost=0, months=60, needs=dict(techs=["tollways"], year=2018), alt=True, short="Kendall Parkway"),  # approx
    # ---------------- transit
    "miami_electric_railway_1906": dict(year=1906, kind="transit", site=[25.7743, -80.1937], sprite="station", overlay=True, cost_ipc=150, local_share=0.05, boost=0.0005, months=8, needs=dict(pop=5000), short="First streetcar"),
    "miami_traction_and_city_railway": dict(year=1922, kind="transit", site=[25.7760, -80.1990], sprite="station", overlay=True, cost_ipc=400, local_share=0.3, boost=0.002, months=18, needs=dict(techs=["electric_streetcar"]), short="City streetcars"),
    "miami_beach_railway": dict(year=1920, auto=True, kind="transit", site=[25.7780, -80.1500], sprite="station", boost=0.001, months=18, needs=dict(projects=["county_causeway_macarthur"]), short="Beach trolley"),
    "coral_gables_rapid_transit": dict(year=1926, auto=True, kind="transit", site=[25.7500, -80.2590], sprite="station", boost=0.0005, months=12, needs=dict(projects=["coral_gables_plan"]), short="Gables trolley"),
    "metrorail": dict(year=1984, kind="transit", arterials=["South Dixie Highway"], sector=[60, 170], within=[0, 22], site=[25.7760, -80.1960], sprite="station", overlay=True, local_share=0.2, boost=0.002, months=60, gives=dict(flags=["metro"]), needs=dict(flags=["rail_bond"]), short="Metrorail"),
    "metromover": dict(year=1986, kind="transit", site=[25.7745, -80.1930], sprite="station", overlay=True, local_share=0.2, boost=0.0005, months=36, needs=dict(projects=["metrorail"]), short="Metromover"),
    "tri_rail": dict(year=1989, kind="transit", rail=["N"], site=[25.7967, -80.2614], sprite="station", local_share=0.2, boost=0.001, months=30, needs=dict(techs=["railroad"], pop=1600000), short="Tri-Rail"),
    "south_dade_busway": dict(year=1997, kind="transit", arterials=["South Dixie Highway"], sector=[60, 170], within=[22, 60], site=[25.6000, -80.3500], sprite="station", local_share=0.4, boost=0.0005, months=24, needs=dict(projects=["metrorail"]), short="South Dade busway"),
    "metrorail_orange_line_airport": dict(year=2012, kind="transit", site=[25.7990, -80.2650], sprite="station", local_share=0.6, boost=0.0005, months=36, needs=dict(projects=["metrorail"], flags=["half_penny"]), short="Airport link"),
    "miami_intermodal_center": dict(year=2012, kind="transit", site=[25.7967, -80.2560], sprite="station", cost_ipc=12000, local_share=0.1, boost=0.0005, months=48, needs=dict(projects=["miami_international_airport_1949"]), short="Intermodal Center"),
    "metrorail_full_network_unbuilt": dict(year=None, kind="transit", site=[25.8900, -80.2450], sprite="station", cost_ipc=60000, local_share=0.3, boost=0.004, months=120, needs=dict(projects=["metrorail"], flags=["full_penny"]), alt=True, short="Full Metrorail"),  # approx
    "baylink": dict(year=None, kind="transit", site=[25.7800, -80.1420], sprite="station", local_share=0.4, boost=0.002, months=60, needs=dict(projects=["metrorail"], flags=["full_penny"]), alt=True, short="Bay Link"),
    "the_underline": dict(year=2021, site=[25.7600, -80.1960], sprite="park", overlay=True, cost_ipc=2000, local_share=0.5, boost=0.0003, months=36, gives=dict(amenity=0.6), needs=dict(projects=["metrorail"]), short="Underline"),
    # ---------------- airports
    "pan_american_field": dict(year=1928, auto=True, site=[25.8050, -80.2750], sprite="airport", boost=0.004, months=12, gives=dict(amenity=0, nuisance=0.15), needs=dict(year=1927), short="Pan American Field"),
    "fort_lauderdale_hollywood_airport": dict(year=1953, site=[26.0725, -80.1528], sprite="airport", cost_ipc=4000, local_share=0.2, boost=0.002, months=36, gives=dict(amenity=0, nuisance=0.2), needs=dict(techs=["airport"], pop=500000), short="Fort Lauderdale airport"),
    "miami_international_airport_1949": dict(year=1949, site=[25.7933, -80.2906], sprite="airport", cost_ipc=9000, local_share=0.3, boost=0.008, months=36, gives=dict(amenity=0, nuisance=0.25, jobs_share=0.03), needs=dict(techs=["airport"], projects=["pan_american_field"], flags=["port_authority"]), short="Miami International"),
    "homestead_air_force_base": dict(year=1942, auto=True, site=[25.4883, -80.3836], sprite="airport", boost=0.001, months=18, gives=dict(amenity=0), needs=dict(year=1941), short="Homestead Air Base"),
    "dinner_key_seaplane_base": dict(year=1934, auto=True, site=[25.7277, -80.2338], sprite="port", boost=0.001, months=12, needs=dict(year=1930), short="Dinner Key clippers"),
    "opa_locka_airport": dict(year=1962, site=[25.9075, -80.2783], sprite="airport", cost_ipc=1500, local_share=0.5, boost=0.0005, months=12, gives=dict(amenity=0), needs=dict(techs=["airport"], pop=900000), short="Opa-locka Airport"),
    "mia_north_terminal": dict(year=2013, site=[25.7960, -80.2800], sprite="airport", local_share=0.05, boost=0.002, months=96, gives=dict(amenity=0), needs=dict(projects=["miami_international_airport_1949"], year=1998), short="North Terminal"),
    "everglades_jetport": dict(year=None, site=[25.8617, -80.6500], sprite="airport", cost_ipc=60000, local_share=0.3, boost=0.003, months=96, gives=dict(amenity=0, nuisance=0.5), needs=dict(flags=["jetport"], techs=["jet_airport"]), alt=True, short="Everglades Jetport"),  # moved east to stay on built-up ground
    # ---------------- water and drainage
    "miami_canal": dict(year=1913, site=[25.7990, -80.2498], sprite="dam", cost_ipc=600, local_share=0.02, boost=0.003, months=30, gives=dict(flood_cap=0.3), needs=dict(flags=["drainage"]), short="Miami Canal"),
    "everglades_drainage_canals": dict(year=1918, site=[26.0940, -80.2300], sprite="dam", local_share=0.01, boost=0.004, months=60, gives=dict(flood_cap=0.5), needs=dict(flags=["drainage"], pop=8000), short="Drainage canals"),
    "central_southern_florida_project": dict(year=1960, site=[25.7600, -80.4900], sprite="reservoir", local_share=0.15, boost=0.004, months=72, gives=dict(flood_cap=2.5), needs=dict(techs=["flood_control"]), short="East Coast levee"),  # approx
    "hialeah_water_plant": dict(year=1925, site=[25.8300, -80.2850], sprite="reservoir", cost_ipc=250, boost=0.003, months=18, needs=dict(techs=["waterworks"], pop=40000), short="Hialeah water plant"),
    "virginia_key_sewage_plant": dict(year=1956, site=[25.7480, -80.1480], sprite="reservoir", local_share=0.6, boost=0.002, months=36, gives=dict(amenity=0, nuisance=0.1), needs=dict(techs=["sewers"], pop=500000), short="Virginia Key plant"),
    "miami_beach_pumps_raised_streets": dict(year=2017, site=[25.7950, -80.1430], sprite="dam", overlay=True, local_share=0.5, boost=0.0005, months=30, gives=dict(flood_cap=0.6), needs=dict(flags=["pumps"]), short="Beach pumps"),
    "back_bay_storm_surge_study": dict(year=None, name="Storm-surge walls and gates on the bay", site=[25.7700, -80.1850], sprite="dam", overlay=True, local_share=0.2, boost=0, months=180, gives=dict(flags=["surge_wall"], flood_cap=3.0), needs=dict(techs=["flood_control"], year=2020), alt=True, short="Surge barrier"),
    # ---------------- institutions
    "jackson_memorial_hospital": dict(year=1918, site=[25.7915, -80.2126], sprite="medical", cost_ipc=300, local_share=0.5, boost=0.001, months=18, needs=dict(pop=20000), short="City Hospital"),
    "university_of_miami": dict(year=1926, auto=True, months=18, site=[25.7216, -80.2793], sprite="campus", boost=0.003, gives=dict(amenity=0.4, flags=["university"]), needs=dict(year=1924, pop=60000), short="Univ. of Miami"),
    "barry_university": dict(year=1940, auto=True, months=12, site=[25.8788, -80.1973], sprite="campus", boost=0.0005, needs=dict(year=1939), short="Barry"),
    "national_hurricane_center": dict(year=1965, site=[25.7544, -80.3836], sprite="museum", cost_ipc=500, local_share=0, boost=0.0003, months=18, needs=dict(pop=900000), short="Hurricane Center"),
    "mount_sinai_medical_center": dict(year=1949, auto=True, months=24, site=[25.8131, -80.1408], sprite="medical", boost=0.0005, needs=dict(year=1946), short="Mount Sinai"),
    "miami_dade_college": dict(year=1961, site=[25.7778, -80.1906], sprite="campus", overlay=True, cost_ipc=2500, local_share=0.25, boost=0.002, months=18, needs=dict(pop=700000), short="Junior College"),
    "baptist_hospital": dict(year=1960, auto=True, months=24, site=[25.6856, -80.3394], sprite="medical", boost=0.0005, needs=dict(year=1958), short="Baptist Hospital"),
    "nova_southeastern_university": dict(year=1964, auto=True, months=24, site=[26.0790, -80.2420], sprite="campus", boost=0.001, needs=dict(year=1962), short="Nova"),
    "florida_international_university": dict(year=1972, site=[25.7570, -80.3740], sprite="campus", cost_ipc=4000, local_share=0.1, boost=0.003, months=24, needs=dict(pop=1100000), short="FIU"),
    "zoo_miami": dict(year=1980, site=[25.6100, -80.4000], sprite="zoo", cost_ipc=3000, boost=0.0005, months=36, gives=dict(amenity=0.6), needs=dict(pop=1800000), short="MetroZoo"),
    # ---------------- industry (private money)
    "homestead_farm_belt": dict(year=1904, auto=True, months=12, site=[25.5283, -80.4903], sprite="market", boost=0.001, gives=dict(amenity=0), needs=dict(projects=["fec_railway_miami"], year=1903), short="Redland farms"),
    "pan_am_miami_base": dict(year=1930, auto=True, months=18, site=[25.8050, -80.2680], sprite="mill", boost=0.001, gives=dict(amenity=0), needs=dict(projects=["pan_american_field"]), short="Pan Am base"),
    "eastern_air_lines_base": dict(year=1946, auto=True, months=24, site=[25.7990, -80.2800], sprite="mill", boost=0.003, gives=dict(amenity=0, nuisance=0.2), needs=dict(year=1944, projects=["pan_american_field"]), short="Eastern Air Lines"),
    "hialeah_garment_district": dict(year=1958, auto=True, months=24, site=[25.8400, -80.2700], sprite="mill", boost=0.002, gives=dict(amenity=0, nuisance=0.2), needs=dict(year=1955), short="Hialeah factories"),
    "turkey_point_power_plant": dict(year=1970, site=[25.4342, -80.3306], sprite="refinery", local_share=0, cost_ipc=20000, boost=0.001, months=36, gives=dict(amenity=0, nuisance=0.2), needs=dict(pop=1100000), short="Turkey Point"),
    "miami_free_zone": dict(year=1979, auto=True, months=24, site=[25.7960, -80.3700], sprite="containers", boost=0.001, gives=dict(amenity=0), needs=dict(year=1976), short="Free Zone"),
    # ---------------- stadiums and halls
    "hialeah_park": dict(year=1925, auto=True, months=12, site=[25.8481, -80.2783], sprite="stadium", boost=0.001, gives=dict(amenity=0.4), needs=dict(year=1923), short="Hialeah Park"),
    "orange_bowl": dict(year=1937, site=[25.7780, -80.2200], sprite="stadium", local_share=0.7, boost=0.001, months=18, needs=dict(pop=200000), short="Orange Bowl"),
    "miami_beach_convention_center": dict(year=1958, site=[25.7948, -80.1332], sprite="convention", cost_ipc=4000, local_share=0.6, boost=0.001, months=24, needs=dict(pop=600000), short="Convention Center"),
    "miami_marine_stadium": dict(year=1963, site=[25.7431, -80.1697], sprite="stadium", on_water=True, local_share=1.0, boost=0.0003, months=18, needs=dict(pop=900000), short="Marine Stadium"),
    "calder_race_course": dict(year=1971, auto=True, months=18, site=[25.9692, -80.2406], sprite="stadium", boost=0.0003, needs=dict(year=1969), short="Calder"),
    "joe_robbie_stadium": dict(year=1987, auto=True, months=24, site=[25.9581, -80.2389], sprite="stadium", boost=0.001, needs=dict(year=1984, pop=1600000), short="Joe Robbie Stadium"),
    "miami_arena": dict(year=1988, site=[25.7811, -80.1947], sprite="arena", local_share=0.8, boost=0.0005, months=24, needs=dict(pop=1700000), short="Miami Arena"),
    "homestead_miami_speedway": dict(year=1995, site=[25.4519, -80.4086], sprite="stadium", local_share=0.6, boost=0.0003, months=18, needs=dict(pop=2000000), short="Speedway"),
    "broward_arena_sunrise": dict(year=1998, site=[26.1583, -80.3256], sprite="arena", local_share=0.8, boost=0.0005, months=24, needs=dict(pop=2200000), short="Sunrise arena"),
    "american_airlines_arena": dict(year=1999, auto=True, months=24, site=[25.7814, -80.1881], sprite="arena", overlay=True, boost=0.0005, needs=dict(year=1996), short="Bayfront arena"),
    "marlins_park": dict(year=2012, site=[25.7781, -80.2197], sprite="ballpark", local_share=0.8, boost=0.0005, months=30, needs=dict(flags=["ballpark_deal"]), short="Marlins Park"),
    "miami_freedom_park_stadium": dict(year=2026, auto=True, months=24, site=[25.7931, -80.2590], sprite="stadium", boost=0.0003, needs=dict(year=2023), short="Freedom Park"),
    # ---------------- landmarks and private building
    "royal_palm_hotel": dict(year=1897, auto=True, months=4, site=[25.7712, -80.1890], sprite="hotel", sprite_opts=dict(color="#e8c25a", roof="#a8402c"), overlay=True, boost=0.004, needs=dict(projects=["fec_railway_miami"]), short="Royal Palm Hotel"),
    "vizcaya": dict(year=1916, auto=True, months=36, site=[25.7436, -80.2103], sprite="museum", boost=0.0005, gives=dict(amenity=0.6), needs=dict(year=1914), short="Vizcaya"),
    "venetian_pool": dict(year=1924, auto=True, months=12, site=[25.7461, -80.2742], sprite="park", boost=0.0003, gives=dict(amenity=0.6), needs=dict(flags=["planned_gables"]), short="Venetian Pool"),
    "coral_gables_plan": dict(year=1925, kind="industry", site=[25.7490, -80.2610], sprite="hall", sprite_opts=dict(color="#d8a878"), local_share=0, boost=0.004, months=30, gives=dict(amenity=0.6, jobs_share=0.005), needs=dict(flags=["planned_gables"]), auto=True, short="Coral Gables"),
    "bayfront_park": dict(year=1925, site=[25.7750, -80.1860], sprite="park", cost_ipc=150, boost=0.001, months=12, gives=dict(amenity=0.7), needs=dict(pop=40000), short="Bayfront Park"),
    "freedom_tower": dict(year=1925, auto=True, months=18, site=[25.7800, -80.1897], sprite="tower", sprite_opts=dict(color="#e3c9a0", height=30, crown="step", glass="#f3e3a2"), overlay=True, boost=0.0005, gate=True, needs=dict(year=1922), short="Freedom Tower"),
    "olympia_theater": dict(year=1926, auto=True, months=12, site=[25.7742, -80.1905], sprite="theater", overlay=True, boost=0.0003, needs=dict(year=1924), short="Olympia Theater"),
    "miami_biltmore_hotel": dict(year=1926, auto=True, months=14, site=[25.7411, -80.2792], sprite="hotel", sprite_opts=dict(color="#d99a6c", roof="#8a3c28"), boost=0.001, needs=dict(flags=["planned_gables"], year=1924), short="Biltmore"),
    "opa_locka_city_hall": dict(year=1926, auto=True, months=12, site=[25.9047, -80.2531], sprite="hall", sprite_opts=dict(color="#e8d8b0"), boost=0.0003, needs=dict(year=1925), short="Opa-locka"),
    "dade_county_courthouse": dict(year=1928, site=[25.7746, -80.1951], sprite="tower", sprite_opts=dict(color="#d9d2c0", height=30, crown="step", glass="#cfe0e8"), overlay=True, local_share=0.1, boost=0.0005, months=36, needs=dict(pop=60000), short="Courthouse"),
    "fairchild_garden": dict(year=1938, auto=True, months=12, site=[25.6787, -80.2737], sprite="park", boost=0.0003, gives=dict(amenity=0.6), needs=dict(year=1936), short="Fairchild Garden"),
    "everglades_national_park": dict(year=1947, site=[25.3950, -80.5830], sprite="park", local_share=0.01, cost_ipc=9000, boost=0.001, months=12, gives=dict(amenity=0.8), needs=dict(year=1934), short="Everglades Park"),
    "crandon_and_haulover_parks": dict(year=1948, site=[25.7102, -80.1564], sprite="park", local_share=0.8, boost=0.001, months=18, gives=dict(amenity=0.8), needs=dict(pop=350000), short="Crandon Park"),
    "fontainebleau": dict(year=1954, auto=True, months=18, site=[25.8181, -80.1222], sprite="hotel", sprite_opts=dict(color="#e8eef2", roof="#88a8c0"), boost=0.001, needs=dict(year=1952), short="Fontainebleau"),
    "miami_seaquarium": dict(year=1955, auto=True, months=12, site=[25.7330, -80.1655], sprite="zoo", boost=0.0003, needs=dict(year=1953, projects=["rickenbacker_causeway"]), short="Seaquarium"),
    "lincoln_road_mall": dict(year=1960, site=[25.7906, -80.1364], sprite="market", overlay=True, cost_ipc=600, local_share=0.5, boost=0.0003, months=12, needs=dict(pop=900000), short="Lincoln Road Mall"),
    "dadeland_mall": dict(year=1962, auto=True, months=18, site=[25.6903, -80.3119], sprite="mall", boost=0.001, needs=dict(year=1960), short="Dadeland"),
    "art_deco_district": dict(year=1980, site=[25.7800, -80.1330], sprite="hotel", sprite_opts=dict(color="#f2a6b8", roof="#7fd0d8"), overlay=True, local_share=0.2, cost_ipc=600, boost=0.001, months=10, gives=dict(amenity=0.6), needs=dict(flags=["art_deco"]), short="Art Deco district"),
    "atlantis_condominium": dict(year=1982, auto=True, months=24, site=[25.7560, -80.1920], sprite="tower", sprite_opts=dict(color="#4a7fc0", height=26, crown="gable", glass="#cfe8f0"), overlay=True, boost=0, needs=dict(year=1980), short="Atlantis"),
    "aventura_mall": dict(year=1983, auto=True, months=24, site=[25.9581, -80.1431], sprite="mall", boost=0.001, needs=dict(year=1981), short="Aventura Mall"),
    "southeast_financial_center": dict(year=1984, auto=True, months=36, site=[25.7723, -80.1877], sprite="tower", sprite_opts=dict(color="#aab4bc", height=50, crown="step", glass="#d6e4ea"), overlay=True, boost=0.0005, needs=dict(techs=["steel_frame"], year=1981), short="Southeast Financial"),
    "government_center": dict(year=1985, site=[25.7756, -80.1967], sprite="hall", overlay=True, cost_ipc=4000, local_share=0.5, boost=0.0005, months=36, needs=dict(flags=["rail_bond"]), short="Government Center"),
    "bayside_marketplace": dict(year=1987, auto=True, months=18, site=[25.7783, -80.1865], sprite="market", overlay=True, boost=0.0005, needs=dict(year=1985), short="Bayside"),
    "centrust_tower": dict(year=1987, auto=True, months=36, site=[25.7720, -80.1912], sprite="tower", sprite_opts=dict(color="#dfe6ea", height=42, crown="step", glass="#bfe0f0"), overlay=True, boost=0, needs=dict(techs=["steel_frame"], year=1983), short="Miami Tower"),
    "arsht_center": dict(year=2006, site=[25.7876, -80.1921], sprite="theater", overlay=True, local_share=0.6, boost=0.0005, months=48, gives=dict(amenity=0.4), needs=dict(pop=2400000), short="Arsht Center"),
    "wynwood_walls": dict(year=2009, auto=True, months=6, site=[25.8010, -80.1994], sprite="museum", overlay=True, boost=0.001, gives=dict(amenity=0.4), needs=dict(year=2008), short="Wynwood Walls"),
    "perez_art_museum": dict(year=2013, site=[25.7859, -80.1862], sprite="museum", overlay=True, local_share=0.7, boost=0.0005, months=30, gives=dict(amenity=0.4), needs=dict(pop=2500000), short="Perez Museum"),
    "brickell_city_centre": dict(year=2016, auto=True, months=36, site=[25.7672, -80.1931], sprite="twin", overlay=True, boost=0.001, needs=dict(year=2012), short="Brickell City Centre"),
    "frost_museum_of_science": dict(year=2017, site=[25.7853, -80.1878], sprite="museum", overlay=True, local_share=0.6, boost=0.0003, months=36, gives=dict(amenity=0.3), needs=dict(pop=2500000), short="Frost Science"),
    "panorama_tower": dict(year=2018, auto=True, months=36, site=[25.7631, -80.1904], sprite="tower", sprite_opts=dict(color="#8fa8b8", height=54, crown="slant", glass="#cfe0ea"), overlay=True, boost=0.0005, needs=dict(year=2014), short="Panorama Tower"),
    # ---------------- never built
    "islandia_causeway": dict(year=None, name="Islandia causeway and the SeaDade oil port", site=[25.4650, -80.3350], sprite="refinery", on_water=True, cost_ipc=20000, local_share=0.2, boost=0.004, months=60, gives=dict(amenity=0, nuisance=0.7), needs=dict(flags=["seadade"]), alt=True, short="SeaDade"),  # approx
}

KIND_FIX = {"stadium": "stadium"}
NAME = {
    "fec_railway_miami": "Flagler's Florida East Coast Railway", "fec_key_west_extension": "The Overseas Railroad to Key West",
    "fec_double_track_1925": "Double track and the Hialeah belt line", "miami_city_docks": "Municipal docks on the bayfront",
    "dodge_island_seaport": "Dodge Island seaport", "county_causeway_macarthur": "County (MacArthur) Causeway",
    "floridas_turnpike_1957": "Sunshine State Parkway (Florida's Turnpike)", "miami_international_airport_1949": "Miami International Airport",
    "miami_electric_railway_1906": "Miami's first streetcar", "miami_traction_and_city_railway": "City electric streetcars",
    "coral_gables_plan": "Coral Gables", "central_southern_florida_project": "East Coast Protective Levee",
    "metrorail_full_network_unbuilt": "The full Metrorail network", "art_deco_district": "Art Deco district",
    "jackson_memorial_hospital": "Miami City Hospital (Jackson Memorial)", "miami_dade_college": "Dade County Junior College",
    "miami_beach_pumps_raised_streets": "Miami Beach pumps and raised streets", "government_cut": "Government Cut",
}

# ------------------------------------------------------------------ events
# Options are [what the real city did] + the researched alternatives, in order.
D = {
    "tuttle_flagler_deal_1895": [dict(hint="Half the land for a railway, a hotel and a platted town."),
                                 dict(hint="Keep every acre. Lots sell by the boatload, slowly.", effects=dict(growth=-0.03, months=60)),
                                 dict(hint="Cash today, and the town is someone else's.", effects=dict(money=0.02, growth=-0.02, months=96))],
    "colored_town_1896": [dict(hint="One crowded district for the people who are building the city. The line lasts for generations."),
                          dict(hint="Anyone may buy anywhere. Some investors and visitors will object.", alt=True, effects=dict(growth=0.0005, revenue=-0.03, months=60)),
                          dict(hint="Still segregation, with more room to live. Streets and water cost money.", effects=dict(money=-0.01))],
    "government_cut_1905": [dict(hint="Ocean ships in the bay. Congress pays for the cut.", effects=dict(flag="harbor")),
                            dict(hint="Key West and Jacksonville keep the ships.", effects=dict(growth=-0.006, months=180)),
                            dict(hint="An exposed harbour that costs far more.", effects=dict(flag="harbor", money=-0.05))],
    "everglades_drainage_1906": [dict(hint="Farmland and lots where there was water. The bill comes later.", effects=dict(flag="drainage")),
                                 dict(hint="The ridge is narrow. Land grows dear.", effects=dict(growth=-0.006, months=360)),
                                 dict(hint="Less land, more water kept for the wells.", alt=True, effects=dict(flag="drainage", growth=-0.0015, months=360))],
    "collins_bridge_1913": [dict(hint="Private money builds a resort town across the bay.", effects=dict(flag="beach_bridge")),
                            dict(hint="Avocados and a ferry.", effects=dict(growth=-0.005, months=180)),
                            dict(hint="The county pays, and collects the taxes.", effects=dict(flag="beach_bridge", money=-0.03, revenue=0.02, months=240))],
    "coral_gables_1925": [dict(hint="A town built to one plan, with rules on every house.", effects=dict(flag="planned_gables")),
                          dict(hint="Sell the lots and let buyers build what they like.", effects=dict(growth=-0.001, months=120)),
                          dict(hint="Annex it under the city's looser rules.", effects=dict(flag="planned_gables", revenue=0.02, growth=-0.0005, months=120))],
    "annexation_1925": [dict(hint="One vote for everyone, and the city grows several times over."),
                        dict(hint="The willing join. The tax base stays smaller.", effects=dict(revenue=-0.04, months=600)),
                        dict(hint="Fewer streets to pave, less tax to collect.", effects=dict(revenue=-0.06, months=600))],
    "great_miami_hurricane_1926": [dict(hint="Real inspectors and a building code. Rebuilding costs more.", effects=dict(money=-0.005)),
                                   dict(hint="Open for the season, and as weak as before.", effects=dict(revenue=0.05, growth=-0.001, months=120)),
                                   dict(hint="Give the low ground back to the water.", alt=True, effects=dict(money=-0.04, growth=-0.001, months=120))],
    "city_shrinks_and_defaults_1931": [dict(hint="Hand back the outlying land, then stop paying interest.", effects=dict(money=0.01)),
                                       dict(hint="Higher taxes in the worst year anyone remembers.", effects=dict(revenue=0.06, growth=-0.006, months=48)),
                                       dict(hint="The county runs the services, and keeps a share.", effects=dict(revenue=-0.05, months=240))],
    "liberty_square_1937": [dict(hint="Decent new homes, far out. A second segregated district grows around them."),
                            dict(hint="Rebuild where people already live, against the landlords' wishes.", alt=True, effects=dict(money=-0.015, growth=0.0003, months=120)),
                            dict(hint="Let Black families buy elsewhere. A fight at city hall.", alt=True, effects=dict(revenue=-0.02, growth=0.001, months=240))],
    "virginia_key_wade_in_1945": [dict(hint="A separate beach, reached by boat until the causeway opens."),
                                  dict(hint="Defend the colour line in court.", effects=dict(growth=-0.001, revenue=-0.01, months=60)),
                                  dict(hint="Every county beach open to everyone, years before the law requires it.", alt=True, effects=dict(growth=0.001, revenue=-0.02, months=60))],
    "county_buys_the_airport_1945": [dict(hint="Revenue bonds, repaid by the airlines.", effects=dict(flag="port_authority")),
                                     dict(hint="Each airline its own field. None of them big.", effects=dict(growth=-0.004, months=240)),
                                     dict(hint="A clean start farther out, at taxpayers' cost.", effects=dict(flag="port_authority", money=-0.05))],
    "great_flood_1947": [dict(hint="Levees, canals and pumps, mostly on federal money.", effects=dict(adopt="flood_control")),
                         dict(hint="Stay on the ridge. Homes grow dear.", effects=dict(growth=-0.005, months=360)),
                         dict(hint="The old drainage districts try again.", effects=dict(growth=-0.001, months=240))],
    "metro_government_1957": [dict(hint="Cities stay; the county takes the area-wide jobs."),
                              dict(hint="One government. Cheaper to run, bitter to pass.", alt=True, effects=dict(revenue=0.03, growth=-0.0005, months=240)),
                              dict(hint="Every city for itself.", effects=dict(revenue=-0.04, months=480))],
    "dodge_island_port_1960": [dict(hint="An island port, and parks where the docks were.", effects=dict(flag="dodge_island")),
                               dict(hint="Cranes on the bayfront, no park downtown.", effects=dict(flag="dodge_island", money=0.005, growth=-0.0005, months=360)),
                               dict(hint="An industrial port on the quiet south bay.", alt=True, effects=dict(flag="seadade", money=-0.02)),
                               dict(hint="Let Fort Lauderdale have the ships.", effects=dict(growth=-0.001, months=360))],
    "i95_through_overtown_1965": [dict(hint="The straight line. Thousands of households in Overtown lose their homes.", effects=dict(flag="interstate_route")),
                                  dict(hint="Along the railway, sparing the heart of the district. Costs more.", alt=True, effects=dict(flag="interstate_route", money=-0.01, growth=0.0003, months=240)),
                                  dict(hint="The interstate stops north of downtown.", effects=dict(growth=-0.001, months=240))],
    "biscayne_monument_1968": [dict(hint="The bay and the keys are protected as a national monument."),
                               dict(hint="A forty-foot channel and refineries on the bay.", alt=True, effects=dict(flag="seadade", growth=0.001, months=180)),
                               dict(hint="A resort city on the keys, no industry.", alt=True, effects=dict(money=0.02, growth=0.0005, months=120))],
    "everglades_jetport_stopped_1970": [dict(hint="One training runway, and the swamp stays a swamp."),
                                        dict(hint="Six runways for supersonic jets, with a road and monorail across the Everglades.", alt=True, effects=dict(flag="jetport", money=-0.02)),
                                        dict(hint="A second airport somewhere drier.", effects=dict(money=-0.02, growth=0.0005, months=240))],
    "decade_of_progress_bonds_1972": [dict(hint="Rail, sewers, hospital and parks on one ballot.", effects=dict(flag="rail_bond", money=-0.02)),
                                      dict(hint="No new debt, and no railway.", effects=dict(growth=-0.001, months=240)),
                                      dict(hint="Sewers and the hospital; buses can carry people.", effects=dict(money=-0.01))],
    "bilingual_county_1973": [dict(hint="Government answers in English and Spanish."),
                              dict(hint="English only. Newcomers and trade notice.", effects=dict(growth=-0.001, months=120)),
                              dict(hint="Translate what is urgent.", effects=dict(growth=-0.0003, months=120))],
    "urban_development_boundary_1975": [dict(hint="Growth stops at a line that takes a supermajority to move."),
                                        dict(hint="Roads and sewers wherever a builder asks.", effects=dict(money=-0.02, revenue=-0.02, growth=0.0005, months=360)),
                                        dict(hint="A line that can never move. Land grows dear.", alt=True, effects=dict(growth=-0.001, months=360))],
    "art_deco_district_listed_1979": [dict(hint="Pastel hotels are saved. Their moment comes.", effects=dict(flag="art_deco")),
                                      dict(hint="Canals and new towers, and years of bulldozers.", effects=dict(money=-0.03, growth=-0.0005, months=240)),
                                      dict(hint="Keep a few showpieces.", effects=dict(growth=-0.0003, months=240))],
    "anti_bilingual_ordinance_1980": [dict(hint="Voters say English only for county business."),
                                      dict(hint="Keep serving both languages.", alt=True, effects=dict(growth=0.0005, months=120)),
                                      dict(hint="Translate emergencies, health and elections.", effects=dict(growth=0.0002, months=120))],
    "hurricane_andrew_1992": [dict(hint="Shutters, tested roofs and inspectors.", effects=dict(adopt="wind_codes", money=-0.01)),
                              dict(hint="Houses back fast, as fragile as before.", effects=dict(revenue=0.03, months=36)),
                              dict(hint="Do not rebuild the most exposed south county.", alt=True, effects=dict(adopt="wind_codes", growth=-0.003, months=120))],
    "incorporation_wave_1995": [dict(hint="Neighbourhoods may become cities and pay something back."),
                                dict(hint="No more new cities.", effects=dict(revenue=0.01, months=360)),
                                dict(hint="Every block in some city; the county does the regional work.", effects=dict(money=-0.01, revenue=0.01, months=360))],
    "city_fiscal_crisis_1996": [dict(hint="A state board, a fire fee and higher charges.", effects=dict(revenue=0.02, months=60)),
                                dict(hint="The City of Miami is dissolved into the county.", alt=True, effects=dict(revenue=-0.02, growth=0.0003, months=240)),
                                dict(hint="The wealthy districts leave with their taxes.", effects=dict(revenue=-0.06, months=240))],
    "miami_circle_1998": [dict(hint="Buy the site and keep the Circle where the Tequesta made it.", effects=dict(money=-0.002)),
                          dict(hint="Dig, record, then pour the foundations.", effects=dict(money=0.001)),
                          dict(hint="Cut the stone out and move it.", effects=dict(money=-0.0005))],
    "transit_tax_2002": [dict(hint="A half cent for transit, with a trust to watch it.", effects=dict(flag="half_penny")),
                         dict(hint="No new tax, no new line.", effects=dict(growth=-0.0005, months=120)),
                         dict(hint="A full cent: enough to build the whole rail map and reach the beach.", alt=True, effects=dict(flag="full_penny", money=-0.04, revenue=-0.02, months=360)),
                         dict(hint="Buses in their own lanes.", effects=dict(money=-0.01, growth=0.0003, months=120))],
    "marlins_ballpark_deal_2009": [dict(hint="Public bonds, no referendum.", effects=dict(flag="ballpark_deal")),
                                   dict(hint="Ask the voters. They may well say no.", effects=dict(growth=-0.0003, months=60)),
                                   dict(hint="The team can look elsewhere.", alt=True, effects=dict(growth=-0.0005, months=120)),
                                   dict(hint="A harder bargain for the public.", effects=dict(flag="ballpark_deal", money=0.004))],
    "miami_21_2009": [dict(hint="A form-based code for the whole city."),
                      dict(hint="Keep the old code and bargain tower by tower.", effects=dict(revenue=0.01, growth=-0.0005, months=120)),
                      dict(hint="Protect the neighbourhoods, leave downtown be.", effects=dict(growth=-0.0003, months=120))],
    "miami_beach_pumps_2014": [dict(hint="Pumps and higher streets now, paid by stormwater fees.", effects=dict(flag="pumps")),
                               dict(hint="Wait for Washington while the tides do not.", effects=dict(revenue=-0.03, growth=-0.001, months=120)),
                               dict(hint="Save the shops; the side streets flood.", effects=dict(growth=-0.0005, months=120)),
                               dict(hint="No new building on the lowest land.", alt=True, effects=dict(growth=-0.001, months=120))],
    "miami_forever_bond_2017": [dict(hint="$400 million for the sea, housing and parks.", effects=dict(money=-0.006, growth=0.0003, months=96)),
                                dict(hint="Leave it to county and federal projects.", effects=dict(growth=-0.0005, months=120)),
                                dict(hint="Drains and sea walls only.", effects=dict(money=-0.003))],
}

# Things that happen to the city whatever you do. flood= is the storm's weight in the game's
# flood model, in inches of three-day rain. The growth after a great storm is the rebuilding: the
# real population curve already holds the recovery, so without it the city would pay twice.
FX = {
    "yellow_fever_1899": dict(epidemic=0.01),
    "land_boom_binder_boys_1925": dict(revenue=0.1, months=14),
    "great_miami_hurricane_1926": dict(flood=14, growth=0.005, months=120),
    "great_flood_1947": dict(flood=15),
    "labor_day_hurricane_1935": dict(growth=0.004, months=120),
    "hurricane_king_1950": dict(growth=0.005, months=120),
    "september_hurricane_1947": dict(flood=10, growth=0.005, months=144),
    "hurricane_donna_1960": dict(flood=8),
    "hurricane_andrew_1992": dict(flood=11, growth=0.0025, months=96),
    "hurricane_katrina_2005": dict(flood=14),
    "housing_bust_2008": dict(revenue=-0.08, months=36),
    "covid_2020": dict(revenue=-0.08, months=18),
    "hurricane_irma_2017": dict(flood=9),
    "fort_lauderdale_flood_2023": dict(flood=20),
}
MOVE = {
    "great_freeze_1894_95": (1896, 7), "tuttle_flagler_deal_1895": (1896, 7), "fec_railway_arrives_1896": (1896, 8), "colored_town_1896": (1896, 8),
    "government_cut_1905": (1902, 6), "everglades_drainage_1906": (1906, 1), "collins_bridge_1913": (1911, 1), "coral_gables_1925": (1921, 11),
    "county_buys_the_airport_1945": (1945, 9), "dodge_island_port_1960": (1959, 6), "i95_through_overtown_1965": (1956, 9),
    "decade_of_progress_bonds_1972": (1972, 11), "art_deco_district_listed_1979": (1979, 5),
}
BIG = {"great_miami_hurricane_1926", "hurricane_andrew_1992", "cuban_revolution_exiles_1959", "mariel_boatlift_1980", "overseas_railroad_1912", "land_boom_binder_boys_1925"}

# A road the real city did not take that the research has no decision for.
EXTRA_EVENTS = [
    dict(id="alt_keep_the_streetcars", year=1940, month=6, title="Buses for the streetcars?", category="transport", kind="decision",
         text="The wires are old and buses can use any street. The city's last trolleys, and the line across the causeway to the beach, are due to stop.",
         decision=dict(question="Let the streetcars go, or buy new cars and keep them?", months=3, real="The last Miami streetcar ran in November 1940.", options=[
             dict(label="Let them go; buses can use any street", hint="What really happened.", historical=True, effects=dict(end_streetcars=1)),
             dict(label="Keep the cars running", hint="A subsidy every year. The lines keep their riders, and the blocks along them stay dense.", alt=True,
                  effects=dict(money=-0.02, revenue=-0.012, months=600, growth=0.0003, flag="kept_streetcars")),
         ])),
]

# ------------------------------------------------------------------ the rest of the pack
# Years the real city got each technology. From the research: airport 1928, flood control 1948,
# jets 1959, wind codes 1994. Shifted: railroad (arrived 1896) to the population floor; freeways
# to 1957 (the Turnpike; the first county expressways opened 1961); light rail to 1983 (Metrorail
# opened 1984). The rest are approximate, several dated to when the town reaches the floor.
REAL_ADOPTION = dict(
    roads2=1896.6, telegraph=1896.6, railroad=1900, horsecar=1906, telephone=1900, public_health=1900, paving=1901,
    gasworks=1906, waterworks=1908, electric_light=1909, automobile=1910, sewers=1914, electric_streetcar=1915, steel_frame=1919,
    ac_commercial=1926, highways=1928, airport=1928, flood_control=1948, ac_home=1954, interstate=1959, freeways=1957,
    jet_airport=1959, tollways=1967, containers=1970, floodplain_rules=1973, light_rail=1983, wind_codes=1994, wide_freeways=2008, internet=1996,
    railroad_note="the line arrived in 1896; the game asks 1,500 people before a city can adopt the railroad",
    zoning_note="Miami has had zoning since the 1930s (rewritten as Miami 21 in 2009). It is left out of the replay because the national rules count zoning as a cost and stop new shops and works on newly zoned land",
    horsecar_note="Miami never ran horsecars; this stands for its first street railway, 1906",
    waterworks_note="Flagler's private water supply came earlier; dated to the national rules' population floor",
    electric_light_note="the Royal Palm Hotel had electric light in 1897; dated to the population floor",
)
FLAG_NAMES = dict(harbor="Needs Congress lobbied for a harbor cut (a decision in the 1900s)", deepwater="Needs a deepwater harbor", drainage="Needs the decision to drain the Everglades",
                  beach_bridge="Needs a bridge to the beach agreed (a decision in the 1910s)", beach_road="Needs the first bridge to the beach", planned_gables="Needs Coral Gables allowed as a planned city",
                  port_authority="Needs the county to buy the airport (a decision in 1945)", dodge_island="Needs the port moved to Dodge Island (a decision in 1959)",
                  interstate_route="Needs a route chosen for the interstate", rail_bond="Needs the 1972 bonds passed", half_penny="Needs the 2002 transit tax",
                  full_penny="Needs the full penny for transit (2002)", art_deco="Needs the Art Deco district kept", ballpark_deal="Needs the 2009 ballpark deal",
                  pumps="Needs Miami Beach to act on the tides (2014)", jetport="Needs the Everglades jetport approved (1970)", seadade="Needs the south bay opened to a port (1959 or 1968)")
# Radial highways the state paves for free once Divided highways is adopted.
HIGHWAY_ROUTES = []
SOURCES = [
    dict(what="History timeline, decisions and population series", name="Researched for this pack from {n_pages} cited pages (U.S. Census, Florida Office of Economic and Demographic Research, BLS and BEA via FRED, Wikipedia and others); every event carries its own links in the pack file", url="", licence="Facts; see each source"),
    dict(what="Project dates, lengths and recorded costs", name="Researched for this pack; each project carries its own links. Where no usable cost was on record the price is a game estimate.", url="", licence="Facts; see each source"),
    dict(what="Years the real city adopted each technology", name="Airport, jets, flood control and wind codes follow the researched timeline; railroad, electric light, freeways and Metrorail are close to it. The other years are approximate dates set for the game, some moved to when the town reaches the national rules' population floor. The road-widening programmes stand for many separate jobs. Florida's Turnpike is not in the map's road data and appears only as markers.", url="", licence="Mixed: see text"),
    dict(what="Population before 1920", name="Estimates for the settlements around Biscayne Bay, built on the 1896 voter roll and the 1900 and 1910 censuses", url="", licence="Approximate"),
    dict(what="Landmark and project sites", name="Latitude and longitude from the research or placed by hand to the nearest half-mile tile; the rail yard, turnpike markers, levee, Kendall Parkway, jetport and SeaDade sites are approximate", url="", licence="Approximate"),
]
DEMOGRAPHICS_NOTE = "Real figures are the census counts for the city of Miami (Dade County where the city series has gaps). Your city's mix is modelled: newcomers arrive in the proportions the census shows for the period, so a city that grows at a different time fills with different people."
