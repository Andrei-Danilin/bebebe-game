// SPEC-020 / SPEC-011 AC 8c: the names of the sprites in assets/ — written by npm run assets (scripts/assets.js) between the
// markers below; do not edit by hand.
// art:start
export const ART_NAMES = [
  "main_tile", "menu_bg", "map_bg_park", "map_bg_field", "map_bg_city", "map_bg_school", "map_bg_beach",
  "map_bg_winter", "story_start", "tutorial_a", "howto_card", "tutorial_b", "tutorial_c", "story_park", "story_field",
  "story_city", "story_school", "story_beach", "story_winter", "story_end", "story_win", "logo", "icon_shield",
  "icon_bandaid", "icon_cupcake", "icon_angry_heart", "icon_pause", "icon_sound", "btn_green", "btn_pink",
  "btn_orange", "btn_grey", "round_play", "round_pause", "round_sound", "round_restart", "cloud_heart_full",
  "cloud_heart_half", "cloud_heart_fading", "cloud_heart_empty", "coin_badge", "ribbon_star", "btn_purple", "btn_blue",
  "house_messy", "house_kids", "house_park_kids", "house_field_kids", "house_city_kids", "house_school_kids",
  "house_park_dad", "house_field_dad", "house_city_dad", "house_school_dad", "house_beach_kids", "house_winter_kids",
  "house_beach_dad", "house_winter_dad", "stop_empty", "stop_current", "stop_locked", "stop_boss", "star_gold",
  "star_empty", "stamp_done", "padlock", "world_park", "world_field", "world_city", "world_school", "world_beach",
  "world_winter", "ui_play", "ui_back", "ui_home", "ui_story", "ui_bag", "ui_gear", "ui_sound_on", "ui_sound_off",
  "ui_fullscreen", "ui_globe", "ui_coin", "ui_gift", "ui_puddle", "ui_sprinkler", "ui_truck", "ui_bell", "ui_wave",
  "item_football", "item_paperplane", "ui_snowprints", "item_watermelon", "item_snowball", "tips_main", "tips_bonus",
  "shop_fast_feet", "shop_long_items", "shop_quick_help", "shop_wardrobe", "shop_items", "shop_upgrades", "hat_cap",
  "hat_beanie", "hat_crown", "hat_bow", "hat_flower", "hat_ears", "hat_headband", "hat_tophat", "hat_viking",
  "hat_pirate", "hat_glasses", "jacket_blue_zip", "jacket_hoodie", "jacket_stripes", "jacket_red_zip", "jacket_cape",
  "jacket_trench", "pants_shorts", "pants_jeans", "pants_striped", "pants_overalls", "pants_joggers",
  "fx_burst_yellow", "fx_burst_red", "fx_burst_pink", "fx_steam_left", "fx_steam_right", "fx_storm_cloud", "fx_stink",
  "fx_dizzy", "fx_hearts", "fx_speed", "fx_dust", "fx_sparkle", "fx_bandaid", "fx_confetti", "phone_kiss", "phone_kit",
  "phone_stick_base", "phone_pause", "phone_stick_knob", "menu_play", "menu_story", "menu_character", "tab_progress",
  "jacket_tshirt", "jacket_orange_stripes", "jacket_purple_zip", "jacket_pink_hoodie", "jacket_teal_zip",
  "jacket_hero_cape", "jacket_ninja", "jacket_sailor", "jacket_raincoat", "hat_ninja", "pants_black", "pants_red",
  "pants_green", "pants_pink_shorts", "pants_purple", "ui_friends", "ui_dice", "ui_question", "ui_pencil", "ui_pack",
  "ui_ear", "ui_map", "ui_check", "ui_cross", "ui_hug", "ui_sleep", "ui_alert", "ui_flag", "ui_eyes", "ui_timer",
  "ui_tiptoe", "ui_skip", "ui_music_on", "ui_music_off", "menu_online", "ui_crown", "ui_bot", "ui_reconnect",
  "ui_unlock", "ui_link", "ui_key", "ui_plus", "ui_friends_bonus", "ui_coin_rain", "sticker_park_3", "sticker_park_6",
  "sticker_park_9", "sticker_park_12", "sticker_park_15", "sticker_park_18", "sticker_field_3", "sticker_field_6",
  "sticker_field_9", "sticker_field_12", "sticker_field_15", "sticker_field_18", "sticker_city_3", "sticker_city_6",
  "sticker_city_9", "sticker_city_12", "sticker_city_15", "sticker_city_18", "sticker_school_3", "sticker_school_6",
  "sticker_school_9", "sticker_school_12", "sticker_school_15", "sticker_school_18", "sticker_beach_3",
  "sticker_beach_6", "sticker_beach_9", "sticker_beach_12", "sticker_beach_15", "sticker_beach_18", "sticker_winter_3",
  "sticker_winter_6", "sticker_winter_9", "sticker_winter_12", "sticker_winter_15", "sticker_winter_18", "ui_album",
  "ui_magnifier", "ui_secrets", "stamp_complete", "sticker_tape", "secret_unknown", "album_page", "item_boots",
  "item_cape", "item_banana", "item_mittens", "item_mega_mittens", "item_kiss", "item_star", "item_coin", "heart_full",
  "heart_half", "heart_empty"
];
// SPEC-040 AC 1: the sprites loaded at start and kept; the others load when a screen draws them and are released when it stops
export const ART_RESIDENT = [
  "menu_bg", "logo", "icon_shield", "icon_bandaid", "icon_cupcake", "icon_angry_heart", "btn_green", "btn_pink",
  "btn_orange", "btn_grey", "round_play", "round_pause", "round_sound", "round_restart", "cloud_heart_full",
  "cloud_heart_half", "cloud_heart_fading", "cloud_heart_empty", "coin_badge", "ribbon_star", "btn_purple", "btn_blue",
  "stop_empty", "stop_current", "stop_locked", "stop_boss", "star_gold", "star_empty", "stamp_done", "padlock",
  "world_park", "world_field", "world_city", "world_school", "world_beach", "world_winter", "ui_play", "ui_back",
  "ui_home", "ui_story", "ui_bag", "ui_gear", "ui_sound_on", "ui_sound_off", "ui_fullscreen", "ui_globe", "ui_coin",
  "ui_gift", "shop_fast_feet", "shop_long_items", "shop_quick_help", "shop_wardrobe", "shop_items", "shop_upgrades",
  "fx_burst_yellow", "fx_burst_red", "fx_burst_pink", "fx_steam_left", "fx_steam_right", "fx_storm_cloud", "fx_stink",
  "fx_dizzy", "fx_hearts", "fx_speed", "fx_dust", "fx_sparkle", "fx_bandaid", "fx_confetti", "phone_kiss", "phone_kit",
  "phone_stick_base", "phone_pause", "phone_stick_knob", "menu_play", "menu_story", "menu_character", "tab_progress",
  "ui_friends", "ui_dice", "ui_question", "ui_pencil", "ui_pack", "ui_ear", "ui_map", "ui_check", "ui_cross", "ui_hug",
  "ui_sleep", "ui_alert", "ui_flag", "ui_eyes", "ui_timer", "ui_tiptoe", "ui_skip", "ui_music_on", "ui_music_off",
  "menu_online", "ui_album", "ui_magnifier", "item_boots", "item_cape", "item_banana", "item_mittens",
  "item_mega_mittens", "item_kiss", "item_star", "item_coin", "heart_full", "heart_half", "heart_empty"
];
// art:end
