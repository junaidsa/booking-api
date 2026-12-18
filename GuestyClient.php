<?php

class GuestyClient
{
    private array $cfg;

    public function __construct(array $cfg)
    {
        $this->cfg = $cfg;
    }

    /** Returns a cached bearer token, requesting a new one only when expired. */
    public function getToken(): string
    {
        $file = $this->cfg['token_cache'];
        if (is_file($file)) {
            $c = json_decode((string)file_get_contents($file), true);
            if (!empty($c['access_token']) && ($c['expires_at'] ?? 0) > time() + 300) {
                return $c['access_token'];
            }
        }

        $res = $this->request('POST', $this->cfg['token_url'], [
            'content-type: application/x-www-form-urlencoded',
        ], http_build_query([
            'grant_type'    => 'client_credentials',
            'scope'         => 'booking_engine:api',
            'client_id'     => $this->cfg['client_id'],
            'client_secret' => $this->cfg['client_secret'],
        ]));

        if ($res['status'] !== 200 || empty($res['body']['access_token'])) {
            throw new RuntimeException('Token request failed (HTTP ' . $res['status'] . '): ' . json_encode($res['body']), $res['status'] ?: 500);
        }

        file_put_contents($file, json_encode([
            'access_token' => $res['body']['access_token'],
            'expires_at'   => time() + (int)($res['body']['expires_in'] ?? 86400),
        ]), LOCK_EX);

        return $res['body']['access_token'];
    }

    /** Authenticated GET. Retries once on 429 with backoff + jitter. */
    public function get(string $url, array $query = []): array
    {
        $query = array_filter($query, fn($v) => $v !== null && $v !== '');
        if ($query) {
            $url .= '?' . http_build_query($query);
        }
        $headers = ['authorization: Bearer ' . $this->getToken()];

        $res = $this->request('GET', $url, $headers);
        if ($res['status'] === 429) {
            usleep(random_int(1000000, 2000000));
            $res = $this->request('GET', $url, $headers);
        }
        return $res;
    }

    /** Authenticated JSON POST. */
    public function post(string $url, array $data): array
    {
        return $this->request('POST', $url, [
            'authorization: Bearer ' . $this->getToken(),
            'content-type: application/json',
        ], json_encode($data));
    }

    public function calendar(string $id, string $from, string $to): array
    {
        return $this->get(rtrim($this->cfg['base_url'], '/') . '/api/listings/' . rawurlencode($id) . '/calendar', ['from' => $from, 'to' => $to]);
    }

    public function quote(array $data): array
    {
        return $this->post(rtrim($this->cfg['base_url'], '/') . '/api/reservations/quotes', $data);
    }

    public function listings(array $query): array
    {
        return $this->get(rtrim($this->cfg['base_url'], '/') . '/api/listings', $query);
    }

    public function listing(string $id, array $query = []): array
    {
        return $this->get(rtrim($this->cfg['base_url'], '/') . '/api/listings/' . rawurlencode($id), $query);
    }

    public function search(array $query): array
    {
        return $this->get(rtrim($this->cfg['search_base_url'], '/') . '/v1/search', $query);
    }

    private function request(string $method, string $url, array $headers = [], ?string $body = null): array
    {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST  => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 30,
            CURLOPT_HTTPHEADER     => array_merge(['accept: application/json'], $headers),
        ]);
        if ($body !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
        }
        $raw    = curl_exec($ch);
        $status = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err    = curl_error($ch);
        curl_close($ch);

        if ($raw === false) {
            throw new RuntimeException('cURL error: ' . $err, 502);
        }
        return ['status' => $status, 'body' => json_decode($raw, true) ?? $raw];
    }
}
