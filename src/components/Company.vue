<template>
    <div class="company-page">
        <div class="header">
            <PageBack/>
            <span class="title">公司</span>
        </div>
        <div class="content">
            <div class="form">
                <input
                    ref="usernameInput"
                    v-model.trim="username"
                    class="jump-input"
                    placeholder="用户名"
                    name="company-username"
                    autocomplete="off"
                    enterkeyhint="next"
                    @keyup.enter="focusPassword"
                />
                <input
                    ref="passwordInput"
                    v-model.trim="password"
                    class="jump-input"
                    type="password"
                    placeholder="密码"
                    name="company-password"
                    autocomplete="off"
                    enterkeyhint="next"
                    @keyup.enter="focusJumpId"
                />
                <input
                    ref="jumpIdInput"
                    v-model.trim="jumpId"
                    class="jump-input"
                    placeholder="跳转id"
                    name="company-jump-id"
                    autocomplete="off"
                    enterkeyhint="go"
                    @keyup.enter="jump"
                />
                <button type="button" class="jump-btn" :disabled="jumping" @click="jump">跳转</button>
            </div>
        </div>
        <Alert
            v-if="showAlert"
            :visible="showAlert"
            :title="alertTitle"
            :message="alertMessage"
            type="error"
            @close="showAlert = false"
        />
    </div>
</template>

<script>
import Http from "../js/Http.js";
import PageBack from "./common/PageBack.vue";
import Alert from "./common/Alert.vue";

export default {
    name: "Company",
    components: { PageBack, Alert },
    data() {
        return {
            username: "",
            password: "",
            jumpId: "",
            jumping: false,
            showAlert: false,
            alertTitle: "跳转失败",
            alertMessage: ""
        };
    },
    methods: {
        focusPassword() {
            this.$refs.passwordInput && this.$refs.passwordInput.focus();
        },
        focusJumpId() {
            this.$refs.jumpIdInput && this.$refs.jumpIdInput.focus();
        },
        jump() {
            const self = this;
            if (!self.username || !self.password || !self.jumpId || self.jumping) {
                return;
            }
            // 点击时先同步开空白页，避免异步回调里 window.open 被拦截
            const win = window.open("about:blank", "_blank");
            self.jumping = true;
            const closeWin = function () {
                if (win && !win.closed) {
                    try {
                        win.close();
                    } catch (e) {
                    }
                }
            };
            Http.sendPost("/company/jump", {
                username: self.username,
                password: self.password,
                jumpId: self.jumpId
            }, function (res) {
                self.jumping = false;
                const url = typeof res.data === "string" ? res.data.trim() : "";
                if (res.code === 200 && url) {
                    if (win && !win.closed) {
                        win.location.href = url;
                    } else {
                        window.open(url, "_blank");
                    }
                    return;
                }
                closeWin();
                self.alertMessage = res.msg || "未返回跳转地址";
                self.showAlert = true;
            }, 15000);
        }
    }
}
</script>

<style scoped>
.company-page {
    position: relative;
    height: 100%;
    width: 100%;
    background: #f8fafc;
}

.header {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    z-index: 10;
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: calc(52px + env(safe-area-inset-top, 0));
    padding: 6px 8px;
    padding-top: calc(6px + env(safe-area-inset-top, 0));
    padding-left: calc(8px + env(safe-area-inset-left, 0));
    padding-right: calc(8px + env(safe-area-inset-right, 0));
    background: #fff;
    border-bottom: 1px solid #ddd;
}

.title {
    font-size: 18px;
    font-weight: 600;
}

.content {
    position: absolute;
    top: calc(52px + env(safe-area-inset-top, 0));
    bottom: 0;
    left: 0;
    right: 0;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    padding: 16px 12px;
    padding-bottom: calc(16px + env(safe-area-inset-bottom, 0));
}

.form {
    display: flex;
    flex-direction: column;
    gap: 12px;
}

.jump-input {
    width: 100%;
}

.jump-btn {
    min-height: 44px;
    padding: 8px 16px;
    border: 1px solid #2563eb;
    border-radius: 10px;
    background: #2563eb;
    color: #fff;
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;
}

.jump-btn:disabled {
    opacity: 0.6;
    cursor: default;
}

.jump-btn:active:not(:disabled) {
    background: #1d4ed8;
}
</style>
