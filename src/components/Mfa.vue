<template>
    <div class="mfa-page">
        <div class="bg-gradient"></div>

        <div class="container">
            <div class="toolbar">
                <button type="button" class="ghost-btn" @click="goMain">← 主页</button>
                <div class="toolbar-title">验证器</div>
                <button type="button" class="ghost-btn" :disabled="loading" @click="reload">刷新</button>
            </div>

            <div v-if="errorMessage" class="banner">{{ errorMessage }}</div>

            <div v-if="!ready" class="empty">
                <div class="empty-title">加载中…</div>
            </div>

            <div v-else-if="entries.length === 0" class="empty">
                <div class="empty-icon">🔐</div>
                <div class="empty-title">{{ errorMessage ? "加载失败" : "暂无验证器" }}</div>
                <div class="empty-sub">在 Mac 端添加后，点右上角刷新同步</div>
            </div>

            <div v-else class="list">
                <button
                    v-for="item in entries"
                    :key="item.id"
                    type="button"
                    class="card"
                    @click="copyCode(item)"
                >
                    <div class="card-top">
                        <div class="issuer-icon" :style="{ background: issuerColor(item.issuer) }">
                            {{ issuerLetter(item.issuer) }}
                        </div>
                        <div class="meta">
                            <div class="issuer">{{ item.issuer || "未命名" }}</div>
                            <div v-if="item.account" class="account">{{ item.account }}</div>
                            <div v-if="item.remark" class="remark">{{ item.remark }}</div>
                        </div>
                        <div v-if="item.type !== 'hotp'" class="remain" :class="{ urgent: remainOf(item) <= 5 }">
                            {{ remainOf(item) }}s
                        </div>
                        <div v-else class="remain">HOTP</div>
                    </div>
                    <div class="card-bottom">
                        <div class="code" :style="{ color: issuerColor(item.issuer) }">{{ codeOf(item) }}</div>
                        <div class="copy-hint" :class="{ copied: copiedId === item.id }">
                            {{ copiedId === item.id ? "已复制" : "复制" }}
                        </div>
                    </div>
                    <div v-if="item.type !== 'hotp'" class="bar">
                        <div
                            class="bar-fill"
                            :class="{ urgent: remainOf(item) <= 5 }"
                            :style="{ width: barWidth(item) }"
                        ></div>
                    </div>
                </button>
            </div>
        </div>
    </div>
</template>

<script>
import Http from "../js/Http.js";
import {generateCode, remainingSeconds} from "../js/Totp.js";

const ISSUER_COLORS = [
    "#667eea",
    "#3b82f6",
    "#ec4899",
    "#f59e0b",
    "#14b8a6",
    "#8b5cf6",
    "#d946ef",
    "#22c55e"
];

export default {
    name: "Mfa",
    data() {
        return {
            entries: [],
            codes: {},
            remains: {},
            copiedId: "",
            loading: false,
            ready: false,
            errorMessage: "",
            tickTimer: null,
            copiedTimer: null,
            ticking: false
        };
    },
    mounted() {
        const self = this;
        self.checkLogin();
        self.tickTimer = setInterval(function () {
            self.refreshCodes();
        }, 500);
    },
    beforeUnmount() {
        if (this.tickTimer) {
            clearInterval(this.tickTimer);
        }
        if (this.copiedTimer) {
            clearTimeout(this.copiedTimer);
        }
    },
    methods: {
        goMain() {
            this.$router.push({path: "/main"});
        },
        checkLogin() {
            const self = this;
            Http.sendGet("/user/isLogin", function (data) {
                if (data.code === 200) {
                    self.reload();
                    return;
                }
                self.$router.replace({path: "/"});
            });
        },
        reload() {
            const self = this;
            if (self.loading) {
                return;
            }
            self.loading = true;
            self.errorMessage = "";
            // GoldTask 在 Render 上冷启动常超过默认 5 秒
            Http.sendGet("/mfa2/list", function (data) {
                self.loading = false;
                self.ready = true;
                if (data.code !== 200 || !Array.isArray(data.data)) {
                    self.errorMessage = data.msg || "加载失败";
                    return;
                }
                self.entries = data.data.map(function (item) {
                    return {
                        id: item.id || item._id,
                        issuer: item.issuer || "未命名",
                        account: item.account || "",
                        remark: item.remark || "",
                        secret: item.secret || "",
                        digits: item.digits,
                        period: item.period,
                        algorithm: item.algorithm,
                        type: String(item.type || "totp").toLowerCase(),
                        counter: item.counter
                    };
                });
                self.refreshCodes();
            }, false, 60000);
        },
        refreshCodes() {
            const self = this;
            if (self.ticking || self.entries.length === 0) {
                return;
            }
            self.ticking = true;
            const now = new Date();
            Promise.all(self.entries.map(function (item) {
                return generateCode(item, now).then(function (code) {
                    return {
                        id: item.id,
                        code: code,
                        remain: remainingSeconds(item, now)
                    };
                });
            })).then(function (rows) {
                const codes = {};
                const remains = {};
                rows.forEach(function (row) {
                    codes[row.id] = row.code;
                    remains[row.id] = row.remain;
                });
                self.codes = codes;
                self.remains = remains;
            }).finally(function () {
                self.ticking = false;
            });
        },
        codeOf(item) {
            return this.codes[item.id] || "------";
        },
        remainOf(item) {
            return this.remains[item.id] || remainingSeconds(item);
        },
        barWidth(item) {
            const period = Number(item.period) > 0 ? Number(item.period) : 30;
            const remain = this.remainOf(item);
            return Math.max(0, Math.min(100, (remain / period) * 100)) + "%";
        },
        issuerLetter(issuer) {
            const text = String(issuer || "未").trim();
            return text ? text.charAt(0).toUpperCase() : "未";
        },
        issuerColor(issuer) {
            const text = String(issuer || "");
            let hash = 5381;
            for (let i = 0; i < text.length; i++) {
                hash = ((hash << 5) + hash) + text.charCodeAt(i);
                hash = hash >>> 0;
            }
            return ISSUER_COLORS[hash % ISSUER_COLORS.length];
        },
        copyCode(item) {
            const self = this;
            const code = self.codeOf(item);
            if (!code || code.indexOf("-") >= 0) {
                return;
            }
            const done = function () {
                self.copiedId = item.id;
                if (self.copiedTimer) {
                    clearTimeout(self.copiedTimer);
                }
                self.copiedTimer = setTimeout(function () {
                    if (self.copiedId === item.id) {
                        self.copiedId = "";
                    }
                }, 1500);
            };
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(code).then(done).catch(function () {
                    self.fallbackCopy(code, done);
                });
                return;
            }
            self.fallbackCopy(code, done);
        },
        fallbackCopy(text, done) {
            const input = document.createElement("textarea");
            input.value = text;
            input.setAttribute("readonly", "readonly");
            input.style.position = "fixed";
            input.style.left = "-9999px";
            document.body.appendChild(input);
            input.select();
            try {
                document.execCommand("copy");
                done();
            } catch (e) {
                console.error(e);
            }
            document.body.removeChild(input);
        }
    }
};
</script>

<style scoped>
* {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
}

.mfa-page {
    min-height: 100vh;
    min-height: 100dvh;
    position: relative;
    overflow-x: hidden;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
}

.bg-gradient {
    position: fixed;
    inset: 0;
    background:
        radial-gradient(circle at 20% 30%, rgba(120, 119, 198, 0.4) 0%, transparent 50%),
        radial-gradient(circle at 80% 70%, rgba(255, 119, 198, 0.3) 0%, transparent 50%),
        radial-gradient(circle at 50% 50%, rgba(99, 102, 241, 0.2) 0%, transparent 60%),
        linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    z-index: 0;
}

.container {
    position: relative;
    z-index: 1;
    max-width: 480px;
    margin: 0 auto;
    padding: calc(16px + env(safe-area-inset-top, 0)) calc(16px + env(safe-area-inset-right, 0)) calc(24px + env(safe-area-inset-bottom, 0)) calc(16px + env(safe-area-inset-left, 0));
}

.toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 14px;
}

.toolbar-title {
    flex: 1;
    text-align: center;
    font-size: 17px;
    font-weight: 700;
    color: #1e1b4b;
}

.ghost-btn {
    min-height: 40px;
    padding: 8px 12px;
    border-radius: 12px;
    border: 1px solid rgba(30, 41, 59, 0.15);
    background: rgba(255, 255, 255, 0.5);
    color: #1e1b4b;
    font-size: 14px;
    font-weight: 600;
    cursor: pointer;
}

.ghost-btn:disabled {
    opacity: 0.6;
    cursor: default;
}

.banner {
    margin-bottom: 12px;
    padding: 10px 12px;
    border-radius: 12px;
    background: rgba(254, 226, 226, 0.9);
    color: #991b1b;
    font-size: 13px;
}

.empty {
    margin-top: 48px;
    text-align: center;
    color: #1e1b4b;
}

.empty-icon {
    font-size: 40px;
    margin-bottom: 10px;
}

.empty-title {
    font-size: 16px;
    font-weight: 700;
}

.empty-sub {
    margin-top: 6px;
    font-size: 13px;
    opacity: 0.75;
}

.list {
    display: flex;
    flex-direction: column;
    gap: 12px;
}

.card {
    width: 100%;
    text-align: left;
    border: 1px solid rgba(255, 255, 255, 0.25);
    border-radius: 18px;
    background: rgba(255, 255, 255, 0.55);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.08);
    padding: 14px 14px 12px;
    cursor: pointer;
}

.card:active {
    transform: scale(0.99);
}

.card-top {
    display: flex;
    align-items: center;
    gap: 10px;
}

.issuer-icon {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    color: #fff;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
}

.meta {
    flex: 1;
    min-width: 0;
}

.issuer {
    font-size: 15px;
    font-weight: 700;
    color: #1e1b4b;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.account,
.remark {
    font-size: 12px;
    color: rgba(30, 27, 75, 0.7);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.remain {
    flex-shrink: 0;
    font-size: 12px;
    font-weight: 700;
    color: #4338ca;
}

.remain.urgent {
    color: #dc2626;
}

.card-bottom {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    margin-top: 12px;
}

.code {
    font-size: 30px;
    font-weight: 700;
    letter-spacing: 0.12em;
    font-variant-numeric: tabular-nums;
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

.copy-hint {
    font-size: 12px;
    font-weight: 600;
    color: rgba(30, 27, 75, 0.55);
}

.copy-hint.copied {
    color: #15803d;
}

.bar {
    margin-top: 10px;
    height: 4px;
    border-radius: 999px;
    background: rgba(30, 41, 59, 0.12);
    overflow: hidden;
}

.bar-fill {
    height: 100%;
    background: #4338ca;
    transition: width 0.4s linear;
}

.bar-fill.urgent {
    background: #dc2626;
}

@media (min-width: 768px) {
    .container {
        max-width: 560px;
        padding-top: calc(24px + env(safe-area-inset-top, 0));
    }
}
</style>
