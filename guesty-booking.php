<?php

/**
 * Plugin Name: Guesty Booking Listings
 * Description: Displays Guesty listings and listing details with the [guesty_booking_list] and [guesty_booking_details] shortcodes.
 * Version: 1.0.0
 * Requires PHP: 7.4
 */

if (!defined('ABSPATH')) {
    exit;
}

final class Guesty_Booking_One_File
{
    private const API_NS = 'guesty-booking/v1';
    private const TOKEN_TRANSIENT = 'guesty_booking_access_token';

    public static function init(): void
    {
        add_action('rest_api_init', [__CLASS__, 'routes']);
        add_shortcode('guesty_booking', [__CLASS__, 'shortcode']);          // auto: list, or details when ?id= is present
        add_shortcode('guesty_booking_list', [__CLASS__, 'shortcode']);     // listings grid only
        add_shortcode('guesty_booking_details', [__CLASS__, 'shortcode']);  // listing details only
    }

    public static function routes(): void
    {
        register_rest_route(self::API_NS, '/listings', [
            'methods' => 'GET',
            'callback' => [__CLASS__, 'listings'],
            'permission_callback' => '__return_true',
        ]);
        register_rest_route(self::API_NS, '/listing/(?P<id>[A-Za-z0-9_-]+)', [
            'methods' => 'GET',
            'callback' => [__CLASS__, 'listing'],
            'permission_callback' => '__return_true',
        ]);
        register_rest_route(self::API_NS, '/calendar/(?P<id>[A-Za-z0-9_-]+)', [
            'methods' => 'GET',
            'callback' => [__CLASS__, 'calendar'],
            'permission_callback' => '__return_true',
        ]);
        register_rest_route(self::API_NS, '/quote', [
            'methods' => 'POST',
            'callback' => [__CLASS__, 'quote'],
            'permission_callback' => '__return_true',
        ]);
    }

    private static function credentials()
    {
        if (!defined('GUESTY_CLIENT_ID') || !defined('GUESTY_CLIENT_SECRET') || !GUESTY_CLIENT_ID || !GUESTY_CLIENT_SECRET) {
            return new WP_Error('guesty_credentials_missing', 'Set GUESTY_CLIENT_ID and GUESTY_CLIENT_SECRET in wp-config.php.', ['status' => 500]);
        }
        return ['client_id' => GUESTY_CLIENT_ID, 'client_secret' => GUESTY_CLIENT_SECRET];
    }

    private static function token()
    {
        $cached = get_transient(self::TOKEN_TRANSIENT);
        if ($cached) return $cached;
        $cfg = self::credentials();
        if (is_wp_error($cfg)) return $cfg;
        $response = wp_remote_post('https://booking.guesty.com/oauth2/token', [
            'timeout' => 30,
            'headers' => ['Content-Type' => 'application/x-www-form-urlencoded', 'Accept' => 'application/json'],
            'body' => ['grant_type' => 'client_credentials', 'scope' => 'booking_engine:api', 'client_id' => $cfg['client_id'], 'client_secret' => $cfg['client_secret']],
        ]);
        if (is_wp_error($response)) return $response;
        $status = wp_remote_retrieve_response_code($response);
        $body = json_decode(wp_remote_retrieve_body($response), true);
        if ($status !== 200 || empty($body['access_token'])) return new WP_Error('guesty_token_error', 'Guesty token request failed.', ['status' => 502]);
        set_transient(self::TOKEN_TRANSIENT, $body['access_token'], max(60, (int)($body['expires_in'] ?? 86400) - 300));
        return $body['access_token'];
    }

    private static function guesty_get(string $url, array $query = [])
    {
        $token = self::token();
        if (is_wp_error($token)) return $token;
        $query = array_filter($query, static fn($v) => $v !== '' && $v !== null);
        $url = add_query_arg($query, $url);
        $response = wp_remote_get($url, ['timeout' => 30, 'headers' => ['Accept' => 'application/json', 'Authorization' => 'Bearer ' . $token]]);
        if (is_wp_error($response)) return $response;
        $status = wp_remote_retrieve_response_code($response);
        $body = json_decode(wp_remote_retrieve_body($response), true);
        if ($status < 200 || $status >= 300) return new WP_Error('guesty_api_error', 'Guesty API returned HTTP ' . $status . '.', ['status' => $status >= 400 && $status < 600 ? $status : 502]);
        return $body;
    }

    private static function guesty_post(string $url, array $body)
    {
        $token = self::token();
        if (is_wp_error($token)) return $token;
        $response = wp_remote_post($url, ['timeout' => 30, 'headers' => ['Accept' => 'application/json', 'Content-Type' => 'application/json', 'Authorization' => 'Bearer ' . $token], 'body' => wp_json_encode($body)]);
        if (is_wp_error($response)) return $response;
        $status = wp_remote_retrieve_response_code($response);
        $data = json_decode(wp_remote_retrieve_body($response), true);
        if ($status < 200 || $status >= 300) {
            $msg = is_array($data) ? ($data['message'] ?? ($data['error']['message'] ?? '')) : '';
            return new WP_Error('guesty_api_error', $msg ?: 'Guesty API returned HTTP ' . $status . '.', ['status' => $status >= 400 && $status < 600 ? $status : 502]);
        }
        return $data;
    }

    private static function valid_date($d): bool
    {
        return is_string($d) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) === 1;
    }

    /** Availability calendar: GET /api/listings/{id}/calendar?from&to */
    public static function calendar(WP_REST_Request $request)
    {
        $from = (string)$request->get_param('from');
        $to = (string)$request->get_param('to');
        if (!self::valid_date($from) || !self::valid_date($to)) return new WP_Error('bad_dates', 'from and to must be YYYY-MM-DD.', ['status' => 400]);
        $res = self::guesty_get('https://booking.guesty.com/api/listings/' . rawurlencode($request['id']) . '/calendar', ['from' => $from, 'to' => $to]);
        return is_wp_error($res) ? $res : rest_ensure_response(['days' => $res]);
    }

    /** Price quote: POST /api/reservations/quotes */
    public static function quote(WP_REST_Request $request)
    {
        $id = (string)$request->get_param('listingId');
        $ci = (string)$request->get_param('checkIn');
        $co = (string)$request->get_param('checkOut');
        $guests = max(1, min(50, (int)($request->get_param('guests') ?: 1)));
        if (!preg_match('/^[A-Za-z0-9_-]+$/', $id) || !self::valid_date($ci) || !self::valid_date($co)) return new WP_Error('bad_request', 'listingId, checkIn and checkOut are required.', ['status' => 400]);
        return self::guesty_post('https://booking.guesty.com/api/reservations/quotes', [
            'listingId' => $id,
            'checkInDateLocalized' => $ci,
            'checkOutDateLocalized' => $co,
            'guestsCount' => $guests,
            'numberOfGuests' => [
                'numberOfAdults' => max(1, min(50, (int)($request->get_param('adults') ?: $guests))),
                'numberOfChildren' => max(0, min(50, (int)$request->get_param('children'))),
                'numberOfInfants' => max(0, min(10, (int)$request->get_param('infants'))),
                'numberOfPets' => max(0, min(10, (int)$request->get_param('pets'))),
            ],
        ]);
    }

    public static function listings(WP_REST_Request $request)
    {
        $allowed = ['minOccupancy', 'numberOfBedrooms', 'numberOfBathrooms', 'propertyType', 'listingType', 'roomType', 'minPrice', 'maxPrice', 'currency', 'includeAmenities', 'excludeAmenities', 'minLng', 'maxLng', 'minLat', 'maxLat', 'city', 'country', 'state', 'neighborhood', 'checkIn', 'checkOut', 'fields', 'limit', 'cursor', 'tags', 'petsAllowed', 'smokingAllowed', 'suitableForEvents', 'suitableForChildren', 'suitableForInfants'];
        $query = [];
        foreach ($allowed as $key) {
            $value = $request->get_param($key);
            if ($value !== null) $query[$key] = $value;
        }
        if (isset($query['limit'])) $query['limit'] = max(1, min(100, (int)$query['limit']));
        return self::guesty_get('https://booking.guesty.com/api/listings', $query);
    }

    public static function listing(WP_REST_Request $request)
    {
        return self::guesty_get('https://booking.guesty.com/api/listings/' . rawurlencode($request['id']));
    }

    public static function assets(): void
    {
        $dir = plugin_dir_path(__FILE__) . 'assets/';
        $url = plugin_dir_url(__FILE__) . 'assets/';
        wp_enqueue_style('guesty-booking-font', 'https://fonts.googleapis.com/css2?family=Jost:wght@400;500;600&family=Libre+Bodoni:wght@400;500&display=swap', [], null);
        wp_enqueue_style('guesty-booking', $url . 'guesty-booking.css', ['guesty-booking-font'], (string)@filemtime($dir . 'guesty-booking.css'));
        wp_enqueue_script('guesty-booking', $url . 'guesty-booking.js', [], (string)@filemtime($dir . 'guesty-booking.js'), true);
    }

    /**
     * [guesty_booking_list details_url="/property_detail/"]  -> grid; "Book Now" goes to details_url?id=...
     * [guesty_booking_details list_url="/holiday_homes/"]    -> details for ?id=...
     * [guesty_booking]                                        -> auto (same page for both)
     */
    public static function shortcode($atts = [], $content = '', $tag = 'guesty_booking'): string
    {
        self::assets();
        $atts = shortcode_atts(['details_url' => '', 'list_url' => ''], (array)$atts, $tag);
        $mode = $tag === 'guesty_booking_list' ? 'list' : ($tag === 'guesty_booking_details' ? 'details' : 'auto');
        $get = static fn(string $k): string => isset($_GET[$k]) ? sanitize_text_field(wp_unslash($_GET[$k])) : '';
        $url = static fn(string $u): string => $u === '' ? '' : esc_url(strpos($u, 'http') === 0 ? $u : home_url($u));
        return sprintf(
            '<div class="guesty-booking" data-api="%s" data-mode="%s" data-details-url="%s" data-list-url="%s" data-id="%s" data-check-in="%s" data-check-out="%s"><div class="skel"></div></div>',
            esc_attr(esc_url_raw(rest_url(self::API_NS . '/'))),
            esc_attr($mode),
            esc_attr($url($atts['details_url'])),
            esc_attr($url($atts['list_url'])),
            esc_attr($get('id')),
            esc_attr($get('checkIn')),
            esc_attr($get('checkOut'))
        );
    }
}

Guesty_Booking_One_File::init();
