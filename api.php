<?php
/**
 * Guesty Booking API - list endpoints.
 *
 *   GET index.php?action=listings&limit=20&city=Miami&checkIn=2026-12-20&checkOut=2026-12-25
 *   GET index.php?action=listings&cursor=<pagination.cursor.next>
 *   GET index.php?action=search&checkIn=...&checkOut=...&guests=2
 */
require __DIR__ . '/GuestyClient.php';

header('Content-Type: application/json; charset=utf-8');

function out(int $status, $data): void
{
    http_response_code($status);
    echo json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}

$cfg = require __DIR__ . '/config.php';
if ($cfg['client_id'] === 'YOUR_CLIENT_ID') {
    out(500, ['error' => 'Set client_id / client_secret in config.php']);
}

$client = new GuestyClient($cfg);
$action = $_GET['action'] ?? 'listings';

// Whitelisted query params per endpoint
$allowed = [
    'listings' => [
        'minOccupancy', 'numberOfBedrooms', 'numberOfBathrooms', 'propertyType', 'listingType', 'roomType',
        'minPrice', 'maxPrice', 'currency', 'includeAmenities', 'excludeAmenities',
        'minLng', 'maxLng', 'minLat', 'maxLat', 'city', 'country', 'state', 'neighborhood',
        'checkIn', 'checkOut', 'fields', 'limit', 'cursor', 'tags',
        'kingBed', 'queenBed', 'doubleBed', 'singleBed', 'sofaBed', 'airMattress', 'bunkBed',
        'floorMattress', 'waterBed', 'toddlerBed', 'crib',
        'petsAllowed', 'smokingAllowed', 'suitableForEvents', 'suitableForChildren', 'suitableForInfants',
    ],
    'listing' => ['fields', 'checkIn', 'checkOut'],
    'search' => ['checkIn', 'checkOut', 'guests', 'adults', 'children', 'location'],
];

if (!isset($allowed[$action])) {
    out(404, ['error' => 'Unknown action', 'available' => array_keys($allowed)]);
}

$query = array_intersect_key($_GET, array_flip($allowed[$action]));
if (isset($query['limit'])) {
    $query['limit'] = max(1, min(100, (int)$query['limit']));
}

try {
    if ($action === 'listing') {
        $id = trim($_GET['id'] ?? '');
        if ($id === '') {
            out(400, ['error' => 'id is required']);
        }
        $res = $client->listing($id, $query);
    } else {
        $res = $action === 'search' ? $client->search($query) : $client->listings($query);
    }
    out($res['status'] ?: 502, $res['body']);
} catch (Throwable $e) {
    $code = $e->getCode();
    out($code >= 400 && $code < 600 ? $code : 500, ['error' => $e->getMessage()]);
}
