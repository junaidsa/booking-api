<?php
/**
 * Local REST bridge with the same routes as the WordPress plugin, so the shared
 * assets/guesty-booking.js + .css work unchanged:
 *   GET  rest.php/listings?limit=9&cursor=..
 *   GET  rest.php/listing/{id}
 *   GET  rest.php/calendar/{id}?from=YYYY-MM-DD&to=YYYY-MM-DD
 *   POST rest.php/quote   {listingId, checkIn, checkOut, guests}
 */
require __DIR__ . '/GuestyClient.php';
header('Content-Type: application/json; charset=utf-8');

function out(int $status, $data): void
{
    http_response_code($status >= 100 && $status < 600 ? $status : 502);
    echo json_encode($data, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    exit;
}
function fail(int $status, $body): void
{
    $m = is_array($body) ? ($body['message'] ?? ($body['error']['message'] ?? ($body['error'] ?? null))) : null;
    out($status, ['message' => is_string($m) && $m !== '' ? $m : 'Guesty API returned HTTP ' . $status . '.']);
}
$isDate = fn($d) => is_string($d) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) === 1;

$client = new GuestyClient(require __DIR__ . '/config.php');
$parts = explode('/', trim($_SERVER['PATH_INFO'] ?? '', '/'));
$route = $parts[0] ?? '';
$id = rawurldecode($parts[1] ?? '');
if ($id !== '' && !preg_match('/^[A-Za-z0-9_-]+$/', $id)) out(400, ['message' => 'Invalid id.']);

try {
    switch ($route) {
        case 'listings':
            $allowed = ['minOccupancy','numberOfBedrooms','numberOfBathrooms','propertyType','listingType','roomType','minPrice','maxPrice','currency','includeAmenities','excludeAmenities','minLng','maxLng','minLat','maxLat','city','country','state','neighborhood','checkIn','checkOut','fields','limit','cursor','tags','petsAllowed','smokingAllowed','suitableForEvents','suitableForChildren','suitableForInfants'];
            $q = array_intersect_key($_GET, array_flip($allowed));
            if (isset($q['limit'])) $q['limit'] = max(1, min(100, (int)$q['limit']));
            $res = $client->listings($q);
            break;
        case 'listing':
            if ($id === '') out(400, ['message' => 'id is required.']);
            $res = $client->listing($id);
            break;
        case 'calendar':
            $from = $_GET['from'] ?? ''; $to = $_GET['to'] ?? '';
            if ($id === '' || !$isDate($from) || !$isDate($to)) out(400, ['message' => 'from and to must be YYYY-MM-DD.']);
            $res = $client->calendar($id, $from, $to);
            if ($res['status'] >= 200 && $res['status'] < 300) $res['body'] = ['days' => $res['body']];
            break;
        case 'quote':
            $b = json_decode((string)file_get_contents('php://input'), true) ?: [];
            $g = max(1, min(50, (int)($b['guests'] ?? 1)));
            if (!preg_match('/^[A-Za-z0-9_-]+$/', (string)($b['listingId'] ?? '')) || !$isDate($b['checkIn'] ?? null) || !$isDate($b['checkOut'] ?? null)) out(400, ['message' => 'listingId, checkIn and checkOut are required.']);
            $ad = max(1, min(50, (int)($b['adults'] ?? $g))); $ng = ['numberOfAdults' => $ad, 'numberOfChildren' => max(0, min(50, (int)($b['children'] ?? 0))), 'numberOfInfants' => max(0, min(10, (int)($b['infants'] ?? 0))), 'numberOfPets' => max(0, min(10, (int)($b['pets'] ?? 0)))];
            $res = $client->quote(['listingId' => $b['listingId'], 'checkInDateLocalized' => $b['checkIn'], 'checkOutDateLocalized' => $b['checkOut'], 'guestsCount' => $g, 'numberOfGuests' => $ng]);
            break;
        default:
            out(404, ['message' => 'Unknown route.']);
    }
    if ($res['status'] >= 200 && $res['status'] < 300) out(200, $res['body']);
    fail($res['status'] ?: 502, $res['body']);
} catch (Throwable $e) {
    out((int)$e->getCode() >= 400 ? (int)$e->getCode() : 500, ['message' => $e->getMessage()]);
}
