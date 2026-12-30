/**
 * 浏览器端 TOTP / HOTP。算法与 iPhone、Mac 的 mfa2 一致：
 * Base32 解码 secret → HMAC → 动态截断 → 按位数取模。
 * 依赖 Web Crypto（HTTPS 或 localhost）。
 */

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function hashName(algorithm) {
    const alg = String(algorithm || "SHA1").toUpperCase().replace("HMAC", "");
    if (alg === "SHA256") {
        return "SHA-256";
    }
    if (alg === "SHA512") {
        return "SHA-512";
    }
    return "SHA-1";
}

function safeDigits(digits) {
    const value = Number(digits) || 6;
    return [6, 7, 8].includes(value) ? value : 6;
}

function safePeriod(period) {
    const value = Number(period) || 30;
    return value > 0 ? value : 30;
}

function isHotp(entry) {
    return String(entry && entry.type ? entry.type : "totp").toLowerCase() === "hotp";
}

/** RFC 4648 Base32 解码；非法字符返回 null。 */
export function decodeBase32(secret) {
    const cleaned = String(secret || "").toUpperCase().replace(/[\s=]/g, "");
    if (!cleaned) {
        return null;
    }
    let buffer = 0;
    let bitsLeft = 0;
    const output = [];
    for (let i = 0; i < cleaned.length; i++) {
        const value = BASE32_ALPHABET.indexOf(cleaned.charAt(i));
        if (value < 0) {
            return null;
        }
        buffer = (buffer << 5) | value;
        bitsLeft += 5;
        if (bitsLeft >= 8) {
            output.push((buffer >> (bitsLeft - 8)) & 0xff);
            bitsLeft -= 8;
        }
    }
    return new Uint8Array(output);
}

function counterBytes(counter) {
    const bytes = new Uint8Array(8);
    let value = BigInt(counter);
    for (let i = 7; i >= 0; i--) {
        bytes[i] = Number(value & 0xffn);
        value >>= 8n;
    }
    return bytes;
}

async function hmac(algorithm, keyBytes, message) {
    const cryptoObj = globalThis.crypto;
    if (!cryptoObj || !cryptoObj.subtle) {
        throw new Error("当前环境不支持 Web Crypto");
    }
    const key = await cryptoObj.subtle.importKey(
        "raw",
        keyBytes,
        {name: "HMAC", hash: hashName(algorithm)},
        false,
        ["sign"]
    );
    const signature = await cryptoObj.subtle.sign("HMAC", key, message);
    return new Uint8Array(signature);
}

function truncate(hash, digits) {
    const offset = hash[hash.length - 1] & 0x0f;
    const binary = ((hash[offset] & 0x7f) << 24)
        | (hash[offset + 1] << 16)
        | (hash[offset + 2] << 8)
        | hash[offset + 3];
    const mod = 10 ** digits;
    return String(binary % mod).padStart(digits, "0");
}

/** 当前周期剩余秒数；HOTP 固定返回 period。 */
export function remainingSeconds(entry, date = new Date()) {
    const period = safePeriod(entry && entry.period);
    if (isHotp(entry)) {
        return period;
    }
    const elapsed = Math.floor(Math.max(0, date.getTime()) / 1000) % period;
    const remain = period - elapsed;
    return remain === 0 ? period : remain;
}

/**
 * 生成当前验证码。密钥异常时返回 "------"。
 * @param {object} entry mfa2 条目（含 secret / digits / period / algorithm / type / counter）
 */
export async function generateCode(entry, date = new Date()) {
    const digits = safeDigits(entry && entry.digits);
    const placeholder = "-".repeat(digits);
    const keyBytes = decodeBase32(entry && entry.secret);
    if (!keyBytes || keyBytes.length === 0) {
        return placeholder;
    }
    try {
        let counter;
        if (isHotp(entry)) {
            counter = Number(entry.counter) || 0;
        } else {
            const period = safePeriod(entry.period);
            counter = Math.floor(Math.max(0, date.getTime()) / 1000 / period);
        }
        const hash = await hmac(entry && entry.algorithm, keyBytes, counterBytes(counter));
        return truncate(hash, digits);
    } catch (e) {
        console.error(e);
        return placeholder;
    }
}

export default {
    decodeBase32,
    remainingSeconds,
    generateCode
};
