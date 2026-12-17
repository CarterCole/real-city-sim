"""Houston: the game's decisions about the researched facts.

The research files (research/houston_*.json) hold the sourced history. This file says which
of it is playable and how much it matters: which projects exist in the game and where they
go, what each decision does, which events move the city. These numbers are design, not
history, and are kept in one place so they are easy to tune.

    python3 tools/curate.py houston              # writes tools/cities/houston.curated.json
    python3 tools/build_city.py houston --offline
    node tools/check_city.mjs houston            # every reference resolves
    node tools/sim_check.mjs houston             # the history still replays

Every name below is optional; tools/curate.py documents the defaults.
"""

# ------------------------------------------------------------------ the yardstick
# The map is 64 miles square: Harris County and the near parts of its neighbours. The
# yardstick is Harris County's census count up to 1940 and the ten-county metro figure from
# 1990, sliding from one to the other between. Both series are real; the slide is ours.
BENCH = dict(
    seed=[[1836.6, 12], [1837.5, 1500]],
    early="county_population", late="metro_population", blend=(1940, 1990),
    note="Yardstick population: Harris County's census count through 1940, the ten-county Houston metro figure from 1990, sliding from one to the other between. Both series are real (U.S. Census; Greater Houston Partnership); the slide between them is the game's.",
)
GOAL = ("Real Houston's best moment against the rest of the country was {peak_year}, at the top of the oil boom, when income per person stood at {peak_pct}% of the national figure. "
        "Its largest size is today's: {late_pop:,} people in the metro in {late_year}. Reach both and you have matched it. Pass them and you have built a Houston that never was.")
START = dict(funds=6000, pop=12,
             text="August 1836. Augustus and John Allen, two brothers from New York, have bought a tract at the head of navigation on Buffalo Bayou and named a town that does not exist yet after the hero of San Jacinto. There are a dozen people and one log cabin.")

# ------------------------------------------------------------------ projects
# sector: compass slice of a route, in map degrees (east 0, south 90, west 180, north 270).
# local_share: the part of the recorded cost the city and county themselves carried (design).
# cost_ipc: where no cost was recorded, a game estimate in multiples of national income per head.
P = {
    # railroads: octant corridors of today's main lines
    "bbbc_railway": dict(year=1853, rail=["SW"], local_share=0.006, boost=0.008, months=24, needs=dict(techs=["railroad"]), short="BBB&C"),
    "houston_texas_central_railway": dict(year=1856, rail=["NW"], boost=0.008, months=30, needs=dict(techs=["railroad"]), short="H&TC"),
    "galveston_houston_henderson_railroad": dict(year=1859, rail=["SE"], boost=0.006, months=24, needs=dict(techs=["railroad"]), short="GH&H"),
    "houston_tap_and_brazoria": dict(year=1860, rail=["S"], boost=0.003, months=18, needs=dict(techs=["railroad"]), short="Tap"),
    "texas_new_orleans_railroad": dict(year=1861, rail=["E"], boost=0.005, months=30, needs=dict(techs=["railroad"]), short="T&NO"),
    "houston_great_northern_ign": dict(year=1873, rail=["N"], boost=0.005, months=30, needs=dict(techs=["railroad"]), short="I&GN"),
    "houston_east_west_texas_railway": dict(year=1877, rail=["NE"], boost=0.004, months=36, needs=dict(techs=["railroad"]), short="HE&WT"),
    "houston_belt_terminal_union_station": dict(year=1911, site=[29.7570, -95.3555], sprite="station", overlay=True, local_share=0.02, boost=0.002, months=30, needs=dict(techs=["railroad"], pop=60000), short="Union Station"),
    # port
    "buffalo_bayou_morgan_channel": dict(year=1876, streams=["Buffalo Bayou"], sector=[320, 60], within=[6, 40], cost_ipc=1500, local_share=0.1, boost=0.004, months=24, gives=dict(flags=["channel12"]), needs=dict(pop=8000), short="12 ft channel"),
    "houston_ship_channel_deep_water_1914": dict(year=1914, streams=["Buffalo Bayou", "San Jacinto River"], sector=[320, 110], within=[5, 70], site=[29.7499, -95.2910], sprite="port", local_share=0.5, boost=0.016, months=36, gives=dict(flags=["deepwater"], nuisance=0.2), needs=dict(year=1890, pop=25000, projects=["buffalo_bayou_morgan_channel"]), short="Turning Basin"),
    "houston_ship_channel_34ft_pwa_1935": dict(year=1935, local_share=0.2, boost=0.003, months=18, needs=dict(projects=["houston_ship_channel_deep_water_1914"]), short="34 ft"),
    "barbours_cut_container_terminal": dict(year=1977, site=[29.6820, -95.0030], sprite="containers", boost=0.004, months=36, gives=dict(nuisance=0.15), needs=dict(techs=["containers"], projects=["houston_ship_channel_deep_water_1914"]), short="Barbours Cut"),
    "houston_galveston_navigation_channels_45ft": dict(year=2005, local_share=0.3, boost=0.003, months=48, needs=dict(projects=["houston_ship_channel_34ft_pwa_1935"], year=1960), short="45 ft"),
    "bayport_container_terminal": dict(year=2007, site=[29.6128, -95.0170], sprite="containers", boost=0.003, months=36, gives=dict(nuisance=0.15), needs=dict(projects=["barbours_cut_container_terminal"]), short="Bayport"),
    "houston_ship_channel_expansion_project_11": dict(year=2023, local_share=0.5, boost=0.002, months=48, needs=dict(projects=["houston_galveston_navigation_channels_45ft"])),
    # industry that arrives by itself when the city is ready for it
    "sinclair_houston_refinery": dict(year=1918, auto=True, months=48, site=[29.7200, -95.2300], sprite="refinery", boost=0.006, gives=dict(nuisance=0.5, flags=["refining"]), needs=dict(year=1905, flags=["oil", "deepwater"]), short="Sinclair refinery"),
    "humble_baytown_refinery": dict(year=1920, auto=True, months=72, site=[29.7450, -95.0100], sprite="refinery", boost=0.006, gives=dict(nuisance=0.5), needs=dict(year=1908, flags=["oil", "deepwater"]), short="Baytown refinery"),
    "sheffield_steel_houston_works": dict(year=1942, auto=True, months=12, site=[29.7400, -95.1250], sprite="mill", boost=0.003, gives=dict(nuisance=0.4), needs=dict(year=1941, flags=["deepwater"], techs=["electric_light"]), short="Sheffield Steel"),
    "brown_shipbuilding_greens_bayou": dict(year=1942, auto=True, months=12, site=[29.7550, -95.1700], sprite="shipyard", boost=0.003, gives=dict(nuisance=0.2), needs=dict(year=1941, flags=["deepwater"]), short="Brown Shipbuilding"),
    "wwii_synthetic_rubber_and_petrochemical_plants": dict(year=1943, auto=True, months=24, site=[29.7150, -95.1500], sprite="refinery", boost=0.012, gives=dict(nuisance=0.6, flags=["petrochem"]), needs=dict(year=1941, flags=["refining"]), short="Petrochemical row"),
    # freeways and toll roads, on their OpenStreetMap alignments
    "gulf_freeway": dict(year=1948, routes=["I 45"], sector=[20, 110], local_share=0.35, boost=0.006, months=48, needs=dict(techs=["freeways"])),
    "loop_610": dict(year=1975, routes=["I 610"], loop=True, boost=0.006, months=96, needs=dict(techs=["freeways"], pop=700000)),
    "east_freeway": dict(year=1966, routes=["I 10", "I 10 EXPR"], sector=[315, 45], boost=0.003, months=60, needs=dict(techs=["freeways"])),
    "eastex_freeway": dict(year=1970, routes=["US 59", "I 69"], sector=[250, 359], boost=0.003, months=60, needs=dict(techs=["freeways"])),
    "katy_freeway": dict(year=1968, routes=["I 10", "I 10 Toll"], sector=[135, 225], boost=0.005, months=60, needs=dict(techs=["freeways"])),
    "north_freeway": dict(year=1963, routes=["I 45"], sector=[225, 315], boost=0.004, months=48, needs=dict(techs=["freeways"])),
    "southwest_freeway": dict(year=1975, routes=["US 59", "I 69"], sector=[90, 200], boost=0.005, months=72, needs=dict(techs=["freeways"])),
    "northwest_freeway": dict(year=1994, routes=["US 290"], boost=0.003, months=96, needs=dict(techs=["freeways"], pop=900000)),
    "la_porte_freeway": dict(year=2000, routes=["TX 225"], boost=0.002, months=72, needs=dict(techs=["freeways"], pop=900000)),
    "south_freeway": dict(year=1984, routes=["TX 288", "TX 288 Toll"], boost=0.003, months=48, needs=dict(techs=["freeways"], pop=1200000)),
    "beltway_8_sam_houston_tollway": dict(year=2011, routes=["BW 8", "SHT"], loop=True, boost=0.006, months=144, needs=dict(techs=["tollways"], projects=["loop_610"]), short="Beltway 8"),
    "hardy_toll_road": dict(year=1988, routes=["HTR"], local_share=0.25, boost=0.002, months=36, needs=dict(techs=["tollways"])),
    "westpark_tollway": dict(year=2005, routes=["WPT"], local_share=0.25, boost=0.002, months=30, needs=dict(techs=["tollways"])),
    "fort_bend_parkway": dict(year=2004, routes=["FBP"], boost=0.001, months=30, needs=dict(techs=["tollways"])),
    "tomball_tollway_sh249": dict(year=2019, routes=["TX 249", "TX 249 Toll", "TBT"], boost=0.001, months=36, needs=dict(techs=["tollways"])),
    "grand_parkway": dict(year=2022, routes=["TX 99", "TX 99 Toll"], loop=True, boost=0.004, months=180, needs=dict(techs=["tollways"], projects=["beltway_8_sam_houston_tollway"])),
    "katy_freeway_expansion": dict(year=2008, routes=["I 10", "I 10 Toll"], sector=[135, 225], within=[8, 46], road_level=6, local_share=0.15, boost=0.004, months=42, needs=dict(techs=["wide_freeways"], projects=["katy_freeway"])),
    "nhhip_i45_north": dict(year=None, name="Rebuild and widen I-45 North (NHHIP)", routes=["I 45"], sector=[225, 315], within=[0, 24], road_level=6, local_share=0.1, boost=0, months=120, needs=dict(techs=["wide_freeways"], projects=["north_freeway"], year=2015), alt=True),
    "fred_hartman_bridge": dict(year=1995, routes=["TX 146", "Spur 330"], site=[29.7030, -95.0180], sprite="bridge", on_water=True, local_share=0.2, boost=0.001, months=48, needs=dict(techs=["freeways"], pop=1500000)),
    # transit
    "metrorail_red_line_2004": dict(year=2004, light_rail=True, sector=[60, 130], local_share=1.0, boost=0.001, months=36, kind="transit", needs=dict(techs=["light_rail"]), short="Red Line"),
    "metrorail_green_purple_lines_2015": dict(year=2015, light_rail=True, local_share=0.5, boost=0.001, months=60, kind="transit", needs=dict(techs=["light_rail"], projects=["metrorail_red_line_2004"], flags=["rail_expansion"]), short="Green & Purple"),
    "metro_rail_referendum_1983": dict(year=None, name="Heavy-rail rapid transit (the 1983 plan)", light_rail=True, local_share=0.5, boost=0, months=96, kind="transit", needs=dict(flags=["heavy_rail"]), alt=True, gives=dict(flags=["rapid_transit"])),
    # airports
    "ellington_field": dict(year=1917, auto=True, months=6, site=[29.6070, -95.1590], sprite="airport", boost=0.001, needs=dict(year=1917), short="Ellington Field"),
    "hobby_airport": dict(year=1937, site=[29.6454, -95.2789], sprite="airport", boost=0.003, months=18, needs=dict(techs=["airport"]), short="Municipal Airport"),
    "houston_intercontinental_airport": dict(year=1969, site=[29.9902, -95.3368], sprite="airport", boost=0.005, months=60, gives=dict(amenity=0, nuisance=0.25), needs=dict(techs=["jet_airport"], projects=["hobby_airport"]), short="Intercontinental"),
    # flood control and water
    "addicks_barker_reservoirs": dict(year=1948, site=[29.7900, -95.6230], sprite="reservoir", cost_ipc=9000, local_share=0.1, boost=0.002, months=48, gives=dict(flood_cap=2.2), needs=dict(techs=["flood_control"]), short="Addicks & Barker"),
    "bayou_channel_rectification": dict(year=1960, streams=["Buffalo Bayou", "Brays Bayou", "White Oak Bayou"], within=[0, 30], cost_ipc=12000, local_share=0.3, boost=0.001, months=84, gives=dict(flood_cap=1.0), needs=dict(techs=["flood_control"])),
    "sims_bayou_federal_project": dict(year=2015, streams=["Sims Bayou"], local_share=0.35, boost=0, months=120, gives=dict(flood_cap=0.4), needs=dict(techs=["flood_control"], year=1975)),
    "project_brays": dict(year=2022, streams=["Brays Bayou"], local_share=0.5, boost=0, months=120, gives=dict(flood_cap=0.5), needs=dict(projects=["bayou_channel_rectification"], year=1980)),
    "harris_county_2018_flood_bond": dict(year=None, hist_start=2018, name="Flood bond programme of 2018", local_share=1.0, boost=0.001, months=120, gives=dict(flood_cap=1.6), needs=dict(flags=["flood_bond"])),
    "coastal_texas_project_ike_dike": dict(year=None, name="Coastal storm-surge barrier (the Ike Dike)", local_share=0.35, boost=0, months=180, gives=dict(flags=["coastal_barrier"]), needs=dict(year=2009, techs=["flood_control"]), alt=True, short="Ike Dike"),
    "hcfcd_stormwater_tunnels_study": dict(year=None, name="Deep stormwater tunnels", local_share=0.6, boost=0, months=180, gives=dict(flood_cap=4.5), needs=dict(year=2019, techs=["flood_control"]), alt=True),
    "lake_houston_dam": dict(year=1954, site=[29.9180, -95.1300], sprite="dam", on_water=True, boost=0.003, months=30, gives=dict(flags=["surface_water"]), needs=dict(techs=["waterworks"], pop=300000), short="Lake Houston dam"),
    "lake_livingston_dam": dict(year=1969, boost=0.002, months=48, local_share=0.6, needs=dict(projects=["lake_houston_dam"])),
    "lake_conroe_dam": dict(year=1973, boost=0.001, months=36, local_share=0.6, needs=dict(projects=["lake_houston_dam"])),
    "luce_bayou_interbasin_transfer": dict(year=2021, boost=0.001, months=48, needs=dict(projects=["lake_livingston_dam"], year=1990)),
    # institutions
    "rice_institute": dict(year=1912, auto=True, months=144, site=[29.7174, -95.4018], sprite="campus", boost=0.003, gives=dict(amenity=0.4, flags=["university"]), needs=dict(year=1900, pop=40000), short="Rice Institute"),
    "university_of_houston": dict(year=1939, site=[29.7199, -95.3422], sprite="campus", boost=0.002, months=24, gives=dict(amenity=0.3), needs=dict(pop=150000), short="Univ. of Houston"),
    "texas_southern_university": dict(year=1947, site=[29.7225, -95.3600], sprite="campus", cost_ipc=1500, boost=0.001, months=24, gives=dict(amenity=0.3), needs=dict(pop=200000), short="Texas Southern"),
    "texas_medical_center": dict(year=1945, site=[29.7079, -95.3970], sprite="medical", cost_ipc=2500, boost=0.008, months=24, gives=dict(amenity=0.3, jobs_share=0.03, flags=["medical"]), needs=dict(flags=["tmc_land"]), short="Medical Center"),
    "nasa_manned_spacecraft_center": dict(year=1963, site=[29.5593, -95.0900], sprite="nasa", local_share=0.04, boost=0.008, months=24, window=[1961, 1963], lost_text="NASA's Manned Spacecraft Center went to another city. 'Tampa, Tranquility Base here' does not have the same ring.", gives=dict(amenity=0.3, jobs_share=0.01, flags=["space"]), needs=dict(year=1961, flags=["nasa_offer", "deepwater", "university"], projects=["hobby_airport"]), short="Manned Spacecraft Center"),
    # landmarks
    "harris_county_courthouse_1910": dict(year=1910, site=[29.7607, -95.3590], sprite="hall", sprite_opts=dict(color="#c9a57c"), overlay=True, local_share=0.5, boost=0.0005, months=30, needs=dict(pop=40000), short="Courthouse"),
    "rice_hotel": dict(year=1913, auto=True, site=[29.7619, -95.3622], sprite="hotel", sprite_opts=dict(color="#b9694c", roof="#7a4a38"), overlay=True, boost=0.0005, months=24, gate=True, needs=dict(year=1880), short="Rice Hotel"),
    "hermann_park": dict(year=1914, site=[29.7184, -95.3908], sprite="zoo", cost_ipc=400, boost=0.001, months=12, gives=dict(amenity=0.6), needs=dict(pop=50000), short="Hermann Park & Zoo"),
    "memorial_park": dict(year=1924, site=[29.7647, -95.4410], sprite="park", cost_ipc=900, boost=0.001, months=12, gives=dict(amenity=0.6), needs=dict(pop=90000), short="Memorial Park"),
    "museum_of_fine_arts_houston": dict(year=1924, auto=True, site=[29.7256, -95.3905], sprite="museum", boost=0.0005, gives=dict(amenity=0.4), months=24, gate=True, needs=dict(year=1895), short="Museum of Fine Arts"),
    "niels_esperson_building": dict(year=1927, auto=True, site=[29.7585, -95.3650], sprite="tower", sprite_opts=dict(color="#d8c8a4", height=30, crown="step", glass="#f3e3a2"), overlay=True, boost=0, months=24, gate=True, needs=dict(techs=["steel_frame"]), short="Esperson Building"),
    "gulf_building": dict(year=1929, auto=True, site=[29.7589, -95.3633], sprite="tower", sprite_opts=dict(color="#c9b996", height=34, crown="step", glass="#f3e3a2"), overlay=True, boost=0.001, months=24, gate=True, needs=dict(techs=["steel_frame"], flags=["oil"]), short="Gulf Building"),
    "houston_city_hall_1939": dict(year=1939, site=[29.7604, -95.3692], sprite="hall", overlay=True, boost=0.0005, months=24, needs=dict(pop=250000), short="City Hall"),
    "san_jacinto_monument": dict(year=1939, site=[29.7497, -95.0807], sprite="monument", local_share=0.1, boost=0.0005, months=36, gives=dict(amenity=0.5), needs=dict(year=1900, pop=200000), short="San Jacinto Monument"),
    "astrodome": dict(year=1965, site=[29.6850, -95.4077], sprite="dome", boost=0.004, months=36, gives=dict(amenity=0.3), needs=dict(flags=["dome_ok"], techs=["ac_commercial"]), short="Astrodome"),
    "astroworld": dict(year=1968, auto=True, site=[29.6760, -95.4040], sprite="fair", boost=0.0005, gives=dict(amenity=0.3), months=36, needs=dict(projects=["astrodome"]), short="AstroWorld"),
    "jones_hall": dict(year=1966, site=[29.7607, -95.3655], sprite="theater", overlay=True, boost=0.0005, months=24, gives=dict(amenity=0.3), needs=dict(pop=900000), short="Jones Hall"),
    "the_galleria": dict(year=1970, auto=True, site=[29.7390, -95.4634], sprite="mall", boost=0.002, gives=dict(amenity=0.3), months=24, gate=True, needs=dict(techs=["freeways", "ac_commercial"]), short="The Galleria"),
    "pennzoil_place": dict(year=1975, auto=True, site=[29.7603, -95.3669], sprite="twin", overlay=True, boost=0.0005, months=36, gate=True, needs=dict(flags=["oil"], techs=["steel_frame"]), short="Pennzoil Place"),
    "the_summit": dict(year=1975, site=[29.7302, -95.4350], sprite="arena", boost=0.0005, months=24, gives=dict(amenity=0.2), needs=dict(pop=1500000), short="The Summit"),
    "texas_commerce_tower": dict(year=1982, auto=True, site=[29.7597, -95.3638], sprite="tower", sprite_opts=dict(color="#9aa3a8", height=52, crown="slant", glass="#d6dde0"), overlay=True, boost=0.0005, months=36, gate=True, needs=dict(flags=["oil"], techs=["steel_frame"]), short="Texas Commerce Tower"),
    "republicbank_center": dict(year=1983, auto=True, site=[29.7602, -95.3660], sprite="tower", sprite_opts=dict(color="#a8684c", height=42, crown="gable", glass="#e8c8a8"), overlay=True, boost=0, months=36, gate=True, needs=dict(techs=["steel_frame"]), short="RepublicBank Center"),
    "transco_tower": dict(year=1983, auto=True, site=[29.7372, -95.4612], sprite="waterwall", boost=0.0005, gives=dict(amenity=0.2), months=24, gate=True, needs=dict(projects=["the_galleria"]), short="Transco Tower"),
    "george_r_brown_convention_center": dict(year=1987, site=[29.7521, -95.3578], sprite="convention", boost=0.001, months=36, needs=dict(pop=2500000), short="George R. Brown"),
    "wortham_theater_center": dict(year=1987, site=[29.7625, -95.3665], sprite="theater", sprite_opts=dict(color="#a8684c"), overlay=True, local_share=0.1, boost=0.0003, months=30, gives=dict(amenity=0.3), needs=dict(pop=2500000), short="Wortham Center"),
    "minute_maid_park": dict(year=2000, site=[29.7572, -95.3555], sprite="ballpark", local_share=0.68, boost=0.001, months=30, gives=dict(amenity=0.25), needs=dict(pop=3500000), short="Downtown ballpark"),
    "nrg_stadium": dict(year=2002, site=[29.6847, -95.4150], sprite="stadium", local_share=0.7, boost=0.001, months=30, gives=dict(amenity=0.2), needs=dict(pop=3500000), short="Football stadium"),
    "toyota_center": dict(year=2003, site=[29.7508, -95.3621], sprite="arena", boost=0.0005, months=24, gives=dict(amenity=0.2), needs=dict(pop=3500000), short="Downtown arena"),
    "discovery_green": dict(year=2008, site=[29.7530, -95.3594], sprite="park", local_share=0.4, boost=0.0005, months=18, gives=dict(amenity=0.7), needs=dict(pop=3500000), short="Discovery Green"),
}

KIND_FIX = {"streetcar": "transit"}
NAME = {
    "buffalo_bayou_morgan_channel": "Morgan's 12-foot channel", "houston_belt_terminal_union_station": "Union Station and the Belt railway",
    "houston_ship_channel_deep_water_1914": "Houston Ship Channel (25 ft)", "houston_ship_channel_34ft_pwa_1935": "Ship Channel deepened to 34 ft",
    "wwii_synthetic_rubber_and_petrochemical_plants": "Wartime rubber and petrochemical plants", "houston_galveston_navigation_channels_45ft": "Ship Channel deepened to 45 ft",
    "sims_bayou_federal_project": "Sims Bayou flood project", "katy_freeway_expansion": "Katy Freeway widening", "metrorail_green_purple_lines_2015": "METRORail Green and Purple Lines",
    "bayport_container_terminal": "Bayport Container Terminal", "bayou_channel_rectification": "Bayou channel straightening", "houston_ship_channel_expansion_project_11": "Ship Channel widening (Project 11)",
}

# ------------------------------------------------------------------ events
# What each real decision does. Options are [the real choice] + the researched alternatives,
# in order. Effects: growth is per year for `months`; revenue is a share of tax income;
# money is a share of one year of the city's whole income (negative costs you).
H, A = "h", "a"
D = {
    "capital_of_republic": [dict(hint="Costs land you could have sold. A government in town means boarding houses, printers and lawyers."),
                            dict(hint="Sell the lots instead.", effects=dict(money=0.03, growth=-0.05, months=30), result="Congress meets elsewhere; the boom town stays a landing."),
                            dict(hint="Cash now, nothing to show for it.", effects=dict(money=-0.02, growth=-0.01, months=24))],
    "first_railroad_1853": [dict(hint="Merchants put up the money. The trade of the Brazos cotton country comes to your landing."),
                            dict(hint="Cheaper today.", effects=dict(money=0.01, growth=-0.01, months=120), result="The wagons still sink to their axles every winter."),
                            dict(hint="Harrisburg becomes the junction.", effects=dict(growth=-0.015, months=180))],
    "yellow_fever_1867": [dict(label="Quarantine, but only once it is in town", hint="What really happened.", effects=dict(epidemic=0.08)),
                          dict(hint="The cotton moves. So does the fever.", effects=dict(epidemic=0.11, revenue=0.1, months=12)),
                          dict(hint="Trade stops for the season; far fewer die.", effects=dict(epidemic=0.03, revenue=-0.4, months=8))],
    "commission_government_1905": [dict(hint="Five commissioners elected citywide."), dict(hint="Each ward keeps its man.", effects=dict(revenue=-0.03, months=120)),
                                   dict(hint="A hired professional runs the departments.", effects=dict(revenue=0.03, months=120))],
    "city_buys_waterworks_1906": [dict(hint="Cheap, clean artesian water. The ground will remember.", effects=dict(money=-0.02, flag="groundwater")),
                                  dict(hint="Costs nothing now.", effects=dict(growth=-0.002, months=120)),
                                  dict(hint="Dear, and decades early. The land will not sink.", effects=dict(money=-0.06, flag="surface_water", growth=0.001, months=240))],
    "houston_plan_ship_channel_bonds": [dict(hint="No city had offered to split the cost with Congress before.", effects=dict(flag="houston_plan")),
                                        dict(hint="Free, if it ever comes.", effects=dict(growth=-0.004, months=120), result="The rivers-and-harbors bill moves on without you this session."),
                                        dict(hint="Galveston has the deep water already.", effects=dict(growth=-0.008, months=240))],
    "zoning_plan_1929": [dict(hint="Builders go on deciding."), dict(hint="You will say what goes where. Housing costs more; refineries stay away from bedrooms.", effects=dict(adopt="zoning")),
                         dict(hint="Old neighbourhoods keep their deed restrictions.", effects=dict(growth=-0.0005, months=120))],
    "jesse_jones_bank_rescue_1931": [dict(hint="No Houston bank fails in the Depression.", effects=dict(money=-0.01)),
                                     dict(hint="A run takes the rest with them.", effects=dict(revenue=-0.25, growth=-0.01, months=48)),
                                     dict(hint="It arrives in 1933.", effects=dict(revenue=-0.15, growth=-0.005, months=36))],
    "great_flood_1935": [dict(hint="A district with taxing power, and the Army Corps for the reservoirs.", effects=dict(adopt="flood_control")),
                         dict(hint="Every owner his own ditch.", effects=dict(growth=-0.002, months=240)),
                         dict(hint="Ruinously expensive.", effects=dict(money=-0.08, growth=-0.004, months=60))],
    "texas_medical_center_1945": [dict(hint="Hospitals and schools get free sites beside the park.", effects=dict(flag="tmc_land")),
                                  dict(hint="The trees stay.", effects=dict(growth=0.0005, months=120), result="The cancer hospital builds elsewhere."),
                                  dict(hint="A quick sale.", effects=dict(money=0.01))],
    "zoning_referendum_1948": [dict(hint="About 69 to 31 against."), dict(hint="Adopt it.", effects=dict(adopt="zoning")), dict(hint="A patchwork.", effects=dict(growth=-0.0005, months=120))],
    "annexation_1948": [dict(hint="The city doubles its area and keeps its tax base."),
                        dict(hint="A ring of small towns, each with its own tax roll.", effects=dict(revenue=-0.08, months=900)),
                        dict(hint="Slower, friendlier.", effects=dict(revenue=-0.04, months=900))],
    "annexation_1956": [dict(hint="Another 108 square miles."), dict(hint="The suburbs' taxes go to someone else.", effects=dict(revenue=-0.05, months=800)),
                        dict(hint="Peace with the neighbours.", effects=dict(revenue=-0.025, months=800))],
    "sit_ins_1960": [dict(hint="Seventy lunch counters integrate in one quiet week, with a news blackout.", effects=dict(flag="integrated")),
                     dict(hint="Nobody eats.", effects=dict(growth=-0.004, revenue=-0.03, months=60)),
                     dict(hint="The pictures go round the world.", effects=dict(growth=-0.006, revenue=-0.05, months=72))],
    "nasa_manned_spacecraft_center_1961": [dict(hint="A thousand acres of ranchland by Clear Lake, free.", effects=dict(flag="nasa_offer", money=-0.002)),
                                           dict(hint="Let the best city win.", result="NASA's site team is courteous."),
                                           dict(hint="Closer in, and far dearer land.", effects=dict(flag="nasa_offer", money=-0.02))],
    "zoning_referendum_1962": [dict(hint="About 57 to 43 against."), dict(hint="Adopt it.", effects=dict(adopt="zoning")), dict(hint="A patchwork.", effects=dict(growth=-0.0005, months=120))],
    "astrodome_1965": [dict(hint="Nobody has roofed a ballpark before. County bonds.", effects=dict(flag="dome_ok")),
                       dict(hint="Cheaper. Bring a fan and mosquito spray.", effects=dict(money=-0.01, growth=0.001, months=120)),
                       dict(hint="The franchise may go elsewhere.", effects=dict(growth=-0.002, months=120))],
    "harta_defeated_1973": [dict(hint="Voters said no."), dict(hint="Rail a generation early.", effects=dict(money=-0.05, growth=0.002, months=240, flag="heavy_rail")),
                            dict(hint="Buses on the freeways.", effects=dict(money=-0.01, growth=0.0005, months=120))],
    "woodlands_and_mud_suburbs_1974": [dict(hint="Developers borrow for their own pipes; you annex them later."),
                                       dict(hint="You pay for the pipes and keep the taxpayers.", effects=dict(money=-0.04, revenue=0.03, growth=-0.003, months=480)),
                                       dict(hint="A hundred little cities.", effects=dict(revenue=-0.05, months=600))],
    "subsidence_district_1975": [dict(hint="River water costs more than wells. The sinking stops.", effects=dict(money=-0.02, flag="surface_water")),
                                 dict(hint="Cheaper this decade.", effects=dict(money=-0.005, flag="sinking", growth=-0.002, months=360)),
                                 dict(hint="Nobody is in charge.", effects=dict(flag="sinking", growth=-0.003, months=360))],
    "clear_lake_annexation_1977": [dict(hint="State law allows it."), dict(hint="They keep their taxes.", effects=dict(revenue=-0.01, months=600)), dict(hint="They will vote no.", effects=dict(revenue=-0.01, months=600))],
    "metro_created_1978": [dict(hint="A penny of sales tax for buses."), dict(hint="The buses keep breaking down.", effects=dict(growth=-0.001, months=240)), dict(hint="Nothing this year.", effects=dict(growth=-0.0015, months=120))],
    "rail_referendum_1983": [dict(hint="Voters said no."), dict(hint="18.5 miles of heavy rail.", effects=dict(money=-0.1, flag="heavy_rail", growth=0.002, months=360)),
                             dict(hint="Busways down the freeway medians.", effects=dict(money=-0.03, growth=0.001, months=240))],
    "oil_bust_trough_1987": [dict(hint="Medicine, space, the port: sell the city for something other than oil.", effects=dict(money=-0.01)),
                             dict(hint="It always has come back.", effects=dict(money=0.01, growth=-0.004, months=96)),
                             dict(hint="Keep the parks mowed.", effects=dict(revenue=0.08, growth=-0.002, months=60))],
    "zoning_referendum_1993": [dict(hint="About 52 to 48 against."), dict(hint="Adopt it.", effects=dict(adopt="zoning")), dict(hint="Block by block.", effects=dict(growth=-0.0005, months=120))],
    "oilers_leave_1996": [dict(hint="The team goes to Tennessee."), dict(hint="Football stays.", effects=dict(money=-0.03, growth=0.0008, months=120)), dict(hint="A patch.", effects=dict(money=-0.01, growth=0.0003, months=60))],
    "kingwood_annexation_1996": [dict(hint="They will go to the Legislature about it."), dict(hint="A prosperous suburb stays off your tax roll.", effects=dict(revenue=-0.008, months=600)),
                                 dict(hint="Share the sales tax.", effects=dict(revenue=-0.004, months=600))],
    "tropical_storm_allison_2001": [dict(hint="Generators and labs go upstairs; flood doors go in.", effects=dict(money=-0.01, flag="tmc_hardened")),
                                    dict(hint="Open again in weeks.", effects=dict(money=-0.003)), dict(hint="Years of disruption.", effects=dict(money=-0.05, growth=-0.001, months=60))],
    "rail_referendum_2003": [dict(hint="52 to 48 in favour.", effects=dict(flag="rail_expansion")), dict(hint="Roads and buses.", effects=dict(growth=0.0003, months=60)), dict(hint="Buses only.")],
    "katrina_evacuees_2005": [dict(hint="As many as a quarter of a million come; many stay.", effects=dict(pop_pct=0.02, money=-0.004)),
                              dict(hint="A cap.", effects=dict(pop_pct=0.007, money=-0.001)), dict(hint="Not your flood.", effects=dict(growth=-0.001, months=60))],
    "hurricane_rita_evacuation_2005": [dict(hint="Millions take to the freeways at once. The storm turns east.", effects=dict(money=-0.003, growth=-0.001, months=12)),
                                       dict(hint="Run from water, hide from wind.", effects=dict(money=-0.001)), dict(hint="The storm turns east.")],
    "hurricane_ike_2008": [dict(hint="More than a decade of studies."), dict(hint="Each town its own wall.", effects=dict(money=-0.02)), dict(hint="Give the shore back.", effects=dict(money=-0.03, growth=-0.001, months=120))],
    "hurricane_harvey_2017": [dict(hint="Remembering Rita, you tell people to stay."), dict(hint="Six million people on flooding freeways.", effects=dict(money=-0.01, growth=-0.002, months=12)),
                              dict(hint="Move the people you know will flood.", effects=dict(money=-0.003, growth=0.001, months=24))],
    "flood_bond_2018": [dict(hint="85% voted yes.", effects=dict(flag="flood_bond")), dict(hint="Wait for Washington.", effects=dict(growth=-0.001, months=120)),
                        dict(hint="Buy out the worst streets only.", effects=dict(money=-0.004, growth=0.0003, months=120))],
    "metronext_bond_2019": [dict(hint="About two to one in favour.", effects=dict(flag="metronext")), dict(hint="No."), dict(hint="More lanes.", effects=dict(growth=0.0005, months=60))],
    "hurricane_beryl_2024": [dict(hint="Stronger poles, trimmed trees, higher bills.", effects=dict(money=-0.005, growth=0.0005, months=120)),
                             dict(hint="Very dear.", effects=dict(money=-0.05, growth=0.001, months=240)), dict(hint="Cheap.", effects=dict(money=-0.01))],
}
# Things that happen to the city whatever you do.
FX = {
    "yellow_fever_1839": dict(epidemic=0.1), "spindletop_1901": dict(flag="oil"),
    # Flood figures are the storm's weight in the game's flood model, in inches of three-day rain over the whole watershed,
    # set so the same storm on a city like the real one wets about the real share of homes. Gauge peaks were higher.
    "floods_1929": dict(flood=10), "great_flood_1935": dict(flood=15), "tropical_storm_claudette_1979": dict(flood=12), "tropical_storm_allison_2001": dict(flood=26),
    "memorial_day_flood_2015": dict(flood=7.6), "tax_day_flood_2016": dict(flood=7.4), "hurricane_harvey_2017": dict(flood=37), "tropical_storm_imelda_2019": dict(flood=7.2),
    "oil_embargo_boom_1973": dict(revenue=0.08, months=96),
    "employment_peak_1982": dict(shock=dict(depth=0.025, months=60, revenue=0.15, real_have=4, mitigators=["texas_medical_center", "nasa_manned_spacecraft_center", "houston_intercontinental_airport", "barbours_cut_container_terminal", "containers", "university_of_houston"])),
    "oil_bust_trough_1987": dict(growth=0.021, months=72),
    "oil_bust_2014": dict(revenue=-0.05, months=30), "covid_oil_negative_2020": dict(revenue=-0.08, months=18),
}
MOVE = {"texas_medical_center_1945": (1943, 6), "astrodome_1965": (1961, 1), "founding_allen_brothers": (1836, 9), "great_flood_1935": (1935, 12)}
BIG = {"spindletop_1901", "galveston_hurricane_1900", "employment_peak_1982", "oil_price_collapse_1986", "first_word_from_moon_1969", "enron_collapse_2001", "juneteenth_1865"}
# Decisions that are not offered once the player already has the technology they are about.
SKIP_IF = {k: "zoning" for k in D if "zoning" in k}

# Three roads the real city did not take, hung on researched events.
EXTRA_EVENTS = [
    dict(id="alt_keep_the_capital", year=1839, month=3, title="The government is packing for Austin", category="politics", kind="decision",
         text="President Lamar wants a capital on the western frontier, and Congress has agreed. The archives and the clerks will go up the Colorado by wagon this autumn. Houston has had fever, mud and a bad press.",
         decision=dict(question="Let the seat of government go, or build a proper brick capitol and fight for it?", months=8, real="The government left in 1839 and never came back.", options=[
             dict(label="Let it go. This is a trading town", hint="What really happened.", historical=True, effects={}),
             dict(label="Build a brick capitol, drain the streets and lobby every congressman", hint="Costly, and Austin's friends are many. In this world the seat of government stays on the bayou.", alt=True,
                  effects=dict(money=-0.06, growth=0.02, months=180, flag="capital"), result="The vote is close, and Houston keeps the capital of Texas."),
         ])),
    dict(id="alt_keep_the_streetcars", year=1940, month=4, title="The streetcar company wants out", category="transport", kind="decision",
         text="Buses are cheaper to run and the tracks are in the way of the motorists. The company asks to pull up the last rails.",
         decision=dict(question="Let the streetcars go, or buy the system and keep it?", months=3, real="The last streetcar ran on June 9, 1940.", options=[
             dict(label="Let them go; buses can use any street", hint="What really happened.", historical=True, effects=dict(end_streetcars=1)),
             dict(label="Buy the lines and keep the cars running", hint="A subsidy every year. The lines keep their riders, and the blocks along them stay dense.", alt=True,
                  effects=dict(money=-0.02, revenue=-0.015, months=600, flag="kept_streetcars")),
         ])),
    dict(id="alt_monorail_1991", year=1991, month=3, title="A monorail for Houston", category="transport", kind="decision",
         text="Voters approved a transit plan in 1988 and the board has picked a 14-mile elevated monorail. A candidate for mayor says the money should go to police and streets instead.",
         decision=dict(question="Build the monorail?", months=10, real="Bob Lanier won the election and the monorail was cancelled; the money went to roads and police.", options=[
             dict(label="Cancel it and spend the money on streets and police", hint="What really happened.", historical=True, effects=dict(growth=0.0005, months=60)),
             dict(label="Build it", hint="$1.27 billion in 1991 dollars. Trains above Westheimer by 1998.", alt=True, effects=dict(money=-0.012, growth=0.0015, months=360, flag="monorail")),
         ])),
]

# ------------------------------------------------------------------ the rest of the pack
REAL_ADOPTION = dict(roads2=1840, railroad=1853, telegraph=1854, gasworks=1868, horsecar=1868, waterworks=1879, telephone=1880, sewers=1902, electric_light=1882, paving=1890,
                     electric_streetcar=1891, steel_frame=1904, public_health=1905, automobile=1910, ac_commercial=1923, airport=1927, highways=1927, flood_control=1937,
                     freeways=1948, ac_home=1950, interstate=1956, containers=1956, jet_airport=1969, tollways=1983, light_rail=2004, wide_freeways=2008, internet=1995,
                     zoning_note="never: voted down in 1948, 1962 and 1993")
FLAG_NAMES = dict(oil="Needs an oil strike within reach", deepwater="Needs a deepwater ship channel", channel12="Needs a dredged channel", refining="Needs refineries on the channel",
                  university="Needs a university", tmc_land="Needs the city to offer the land (a decision in the 1940s)", nasa_offer="Needs a site offered to NASA (a decision in 1961)",
                  dome_ok="Needs the voters to back a domed stadium (a decision in 1961)", flood_bond="Needs the voters to pass a flood bond (2018)", rail_expansion="Needs the 2003 rail vote won",
                  heavy_rail="Needs a rapid-transit plan approved by the voters (1973 or 1983)")
# Radial highways the state paves for free once Divided highways is adopted (refs as OpenStreetMap writes them).
HIGHWAY_ROUTES = ["I 45", "I 10", "US 59", "I 69", "US 290", "US 90", "TX 288", "TX 225", "TX 249", "TX 146", "TX 6"]
# Which business categories wait for a flag before they open.
BUSINESS_FLAGS = {"oil": "oil", "oilfield_services": "oil", "petrochem": "deepwater", "shipping": "channel12"}
# Shown in the Almanac. {n_pages} is the number of distinct pages the timeline cites.
SOURCES = [
    dict(what="History timeline, decisions, population, income and jobs series", name="Researched for this pack from {n_pages} cited pages (U.S. Census, Greater Houston Partnership, BEA via FRED, EIA, NWS, HCFCD and others); every event carries its own links in the pack file", url="https://www.houston.org/houston-data", licence="Facts; see each source"),
    dict(what="Project dates, lengths and recorded costs", name="Researched for this pack, chiefly from Erik Slotboom's Houston Freeways, TxDOT, HCTRA, Port Houston and National Register documents; each project carries its own links", url="http://www.houstonfreeways.com/", licence="Facts; see each source"),
    dict(what="Years the real city adopted each technology", name="Taken from the researched timeline where it gives one (railroad, mule cars, water works, electric light, electric streetcars, sewers, first air-conditioned building, freeway, Interstate, jet airport, toll roads, light rail). Telegraph, gas works, paving, steel frame, mosquito control, automobile, highways, home air conditioning and broadband are approximate dates set for the game.", url="", licence="Mixed: see text"),
    dict(what="Landmark and project sites", name="Latitude and longitude of well-known sites, placed by hand to the nearest half-mile tile", url="", licence="Approximate"),
]
DEMOGRAPHICS_NOTE = "Real figures are the census counts for the city of Houston (Harris County before the city series begins). Your city's mix is modelled: newcomers arrive in the proportions the census shows for the period, so a city that grows at a different time fills with different people."
