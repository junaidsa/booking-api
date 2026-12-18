<?php
// Put your credentials here (or set GUESTY_CLIENT_ID / GUESTY_CLIENT_SECRET env vars).
// Do not commit or publish this file.
return [
    'client_id'     => getenv('GUESTY_CLIENT_ID')     ?: '0oay5hv3liNpt0Zev5d7',
    'client_secret' => getenv('GUESTY_CLIENT_SECRET') ?: 'Uberf6Wm7LdOE5G2EfaF2NyBnq_jMPJCYaeMnyeh3s79OnOJw6sHAQcFZuPP8kCi',

    'token_url'     => 'https://booking.guesty.com/oauth2/token',
    // Listings list spec: GET {base_url}/api/listings
    'base_url'      => 'https://booking.guesty.com',
    // Quick-start search: GET {search_base_url}/v1/search
    'search_base_url' => 'https://booking-api.guesty.com',

    // Token is valid 24h but renewals are limited (3-5 per 24h), so it is cached on disk.
    'token_cache'   => sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'guesty_booking_token.json',
];
