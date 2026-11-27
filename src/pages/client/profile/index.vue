<template>
  <view :style="appThemeStyle" class="club-page profile-page">
    <view class="profile-hero" @tap="handleHeroTap">
      <view class="hero-glow hero-glow--left"></view>
      <view class="hero-glow hero-glow--right"></view>
      <view class="hero-top">
        <view class="avatar-wrap">
          <image v-if="displayAvatarUrl" class="avatar-img" :src="displayAvatarUrl" mode="aspectFill" />
          <text v-else class="avatar-text">{{ displayInitial }}</text>
        </view>
        <view class="hero-info">
          <view class="hero-name-row">
            <text class="hero-name">{{ displayName }}</text>
            <text class="hero-arrow">{{ isLoggedIn ? '›' : '登录 ›' }}</text>
          </view>
          <view class="hero-id-row">
            <text v-if="isLoggedIn" class="hero-id">{{ profileIdText }}</text>
            <text class="hero-status" :class="statusClass"><text class="status-dot"></text>{{ statusText }}</text>
          </view>
        </view>
      </view>
    </view>

    <ThemePicker />

    <view v-if="isLoggedIn" class="wallet-entry-card" @tap="goWallet">
      <view class="wallet-entry-head">
        <view>
          <text class="wallet-entry-eyebrow">可用钻石</text>
          <view v-if="walletOverview || !walletLoadFailed" class="wallet-entry-balance"><text>💎</text><text>{{ walletBalance }}</text></view>
          <view v-else class="wallet-entry-balance wallet-entry-balance--error" @tap.stop="retryWalletOverview"><text>加载失败 · 点击重试</text></view>
        </view>
        <view
          class="wallet-entry-recharge"
          :class="{ 'wallet-entry-recharge--disabled': accountRestriction.restricted }"
          @tap.stop="goRecharge"
        >{{ accountRestriction.restricted ? '账户受限' : '充值钻石' }}</view>
      </view>
      <view class="wallet-entry-foot">
        <text>查看明细 ›</text>
      </view>
    </view>

    <VipSummaryCard v-if="isLoggedIn && profile" :profile="profile" />

    <view v-if="!isLoggedIn" class="guest-card">
      <view class="guest-icon"><image class="entry-icon" :src="uiIcons.guest" mode="aspectFit" /></view>
      <view class="guest-main">
        <text class="guest-title">当前为游客模式</text>
      </view>
      <button class="guest-login-btn" @tap="openLogin">微信登录</button>
      <button class="guest-browse-btn" @tap="switchMainTab('home')">继续浏览首页</button>
    </view>

    <view v-if="isLoggedIn && profile?.player" class="player-summary-card">
      <view class="card-head">
        <text class="card-title">陪玩师信息</text>
        <view class="online-toggle" :class="{ off: !isPlayerOnline, disabled: !canAcceptOrders }" @tap="togglePlayerOnline">
          <text>{{ onlineUpdating ? '同步中' : (!canAcceptOrders ? '接单暂停' : (isPlayerOnline ? '接单已开启' : '休息中')) }}</text>
          <view class="online-dot"></view>
        </view>
      </view>
      <view class="player-meta"><text>{{ profile.player.type_name || '陪玩师' }}</text><text>TC: {{ profile.player.id }}</text><text>{{ profile.player.presence_online ? '在线（自动）' : '离线（自动）' }}</text></view>
      <view class="stats-row">
        <view><text>{{ profile.player.total_orders || 0 }}</text><text>接单</text></view>
        <view><text>{{ playerRatingText }}</text><text>综合评分</text></view>
        <view><text>{{ profile.player.rating_count || 0 }}</text><text>评价数量</text></view>
      </view>
      <view v-if="!canAcceptOrders" class="warning-banner">管理员已暂停你的接单权限，请到设置页查看或联系客服。</view>
      <view v-if="profile.application?.reject_reason" class="warning-banner">审核未通过：{{ profile.application.reject_reason }}</view>
    </view>

    <view class="quick-grid">
      <view class="quick-item quick-item--primary" @tap="switchMainTab('order')">
        <view class="quick-icon"><image class="entry-icon" :src="uiIcons.order" mode="aspectFit" /></view>
        <view><text class="quick-title">我要点单</text></view>
      </view>
      <view class="quick-item" @tap="switchMainTab('query')">
        <view class="quick-icon"><image class="entry-icon" :src="uiIcons.query" mode="aspectFit" /></view>
        <view><text class="quick-title">我的订单</text></view>
      </view>
      <view class="quick-item" @tap="handlePlayerAction">
        <view class="quick-icon"><image class="entry-icon" :src="uiIcons.grab" mode="aspectFit" /></view>
        <view><text class="quick-title">抢单大厅</text><text v-if="playerActionStatus" class="quick-status">{{ playerActionStatus }}</text></view>
      </view>
      <view class="quick-item" @tap="handlePlayerCenterAction">
        <view class="quick-icon"><image class="entry-icon" :src="profile?.player_status === 'approved' ? uiIcons.reviews : uiIcons.apply" mode="aspectFit" /></view>
        <view><text class="quick-title">{{ playerCenterTitle }}</text></view>
      </view>
    </view>

    <view v-if="isLoggedIn && !profile?.player" class="player-card">
      <view class="card-head">
        <text class="card-title">陪玩师信息</text>
        <button v-if="profile?.player_status === 'pending'" class="refresh-link" :loading="refreshing" :disabled="refreshing" @tap.stop="handleManualRefresh">{{ refreshing ? '刷新中' : '刷新状态' }}</button>
      </view>
      <view class="player-empty">
        <view class="empty-icon"><image class="entry-icon" :src="uiIcons.apply" mode="aspectFit" /></view>
        <text class="empty-title">{{ playerEmptyTitle }}</text>
        <button class="apply-btn" @tap="handlePlayerAction">{{ playerActionTitle }}</button>
      </view>
    </view>

    <view class="list-card">
      <view v-if="isLoggedIn" class="list-item" @tap="go('/pages/client/patronage/records')"><view class="list-icon"><image class="entry-icon" :src="uiIcons.query" mode="aspectFit" /></view><text class="list-label">冠名 / 包天记录</text><image class="chevron" :src="uiIcons.chevron" mode="aspectFit" /></view>
      <view v-if="isLoggedIn" class="list-item" @tap="go('/pages/client/gifts/index')"><view class="list-icon"><image class="entry-icon" :src="uiIcons.query" mode="aspectFit" /></view><text class="list-label">我的礼物</text><image class="chevron" :src="uiIcons.chevron" mode="aspectFit" /></view>
      <view v-if="isLoggedIn && profile?.player_status === 'approved'" class="list-item" @tap="go('/pages/player/kook-binding/index')"><view class="list-icon"><image class="entry-icon" :src="uiIcons.notification" mode="aspectFit" /></view><text class="list-label">接单通知</text><image class="chevron" :src="uiIcons.chevron" mode="aspectFit" /></view>
      <view class="list-item" data-action="boss-notice" @tap="go('/pages/client/help/boss-notice')"><view class="list-icon"><image class="entry-icon" :src="uiIcons.order" mode="aspectFit" /></view><text class="list-label">老板须知</text><image class="chevron" :src="uiIcons.chevron" mode="aspectFit" /></view>
      <view class="list-item" data-action="player-rules" @tap="go('/pages/client/help/player-rules')"><view class="list-icon"><image class="entry-icon" :src="uiIcons.shield" mode="aspectFit" /></view><text class="list-label">陪玩守则</text><image class="chevron" :src="uiIcons.chevron" mode="aspectFit" /></view>
      <view class="list-item" data-action="help-rules" @tap="go('/pages/client/help/index')"><view class="list-icon"><image class="entry-icon" :src="uiIcons.terms" mode="aspectFit" /></view><text class="list-label">帮助与规则</text><image class="chevron" :src="uiIcons.chevron" mode="aspectFit" /></view>
      <view class="list-item" @tap="handleService"><view class="list-icon"><image class="entry-icon" :src="uiIcons.terms" mode="aspectFit" /></view><text class="list-label">服务条款</text><image class="chevron" :src="uiIcons.chevron" mode="aspectFit" /></view>
      <view class="list-item" @tap="go('/pages/client/customer-service/index')"><view class="list-icon"><image class="entry-icon" :src="uiIcons.support" mode="aspectFit" /></view><text class="list-label">联系客服</text><image class="chevron" :src="uiIcons.chevron" mode="aspectFit" /></view>
      <view class="list-item" @tap="go('/pages/client/complaints/index')"><view class="list-icon"><image class="entry-icon" :src="uiIcons.feedback" mode="aspectFit" /></view><text class="list-label">投诉与反馈</text><image class="chevron" :src="uiIcons.chevron" mode="aspectFit" /></view>
      <view class="list-item" @tap="handleSettings"><view class="list-icon"><image class="entry-icon" :src="uiIcons.settings" mode="aspectFit" /></view><text class="list-label">设置</text><image class="chevron" :src="uiIcons.chevron" mode="aspectFit" /></view>
    </view>

    <MainBottomTabs active="profile" @select="handleMainTabSelect" />
  </view>
</template>

<script setup lang="ts">
import { onShow } from '@dcloudio/uni-app'
import { computed, onUnmounted, ref } from 'vue'
import { updatePlayerOnlineStatus } from '@/api/player'
import { getWalletOverview, type WalletOverview } from '@/api/wallet'
import MainBottomTabs from '@/components/MainBottomTabs.vue'
import ThemePicker from '@/components/ThemePicker.vue'
import VipSummaryCard from '@/components/VipSummaryCard.vue'
import { uiIcons } from '@/utils/uiIcons'
import { getAccountRestrictionView, showAccountRestrictionModal } from '@/utils/accountRestriction'
import { getClientProfile, normalizeAvatarUrl, setPlayerOnlineStatus, syncClientProfile, type ClientProfile } from '@/utils/client'
import { formatDiamonds } from '@/utils/diamonds'
import { getErrorMessage, success, toast } from '@/utils/feedback'
import { go, goMain as switchMainTab, type MainTab } from '@/utils/nav'
import { getStorage } from '@/utils/storage'
import { SESSION_EXPIRED_EVENT } from '@/utils/sessionExpiry'
import { appThemeStyle } from '@/utils/theme'

const profile = ref<ClientProfile | null>(null)
const isLoggedIn = ref(false)
const onlineUpdating = ref(false)
const refreshing = ref(false)
const walletOverview = ref<WalletOverview | null>(null)
const walletLoadFailed = ref(false)

function clearExpiredProfile(tokenKey: string) {
  if (tokenKey !== 'token') return
  isLoggedIn.value = false
  profile.value = null
  walletOverview.value = null
  walletLoadFailed.value = false
}
uni.$on(SESSION_EXPIRED_EVENT, clearExpiredProfile)
onUnmounted(() => uni.$off(SESSION_EXPIRED_EVENT, clearExpiredProfile))

const displayAvatarUrl = computed(() => isLoggedIn.value ? normalizeAvatarUrl(profile.value?.avatarUrl || profile.value?.avatar_url) : '')
const displayName = computed(() => {
  if (!isLoggedIn.value) return '游客用户'
  return profile.value?.nickname?.trim() || profile.value?.player?.name?.trim() || '微信用户'
})
const displayInitial = computed(() => displayName.value.slice(0, 1) || '游')
const profileIdText = computed(() => {
  if (!isLoggedIn.value) return ''
  const openid = profile.value?.openid || profile.value?.open_id || profile.value?.wechat_openid
  return openid ? `ID: ${openid.slice(-8).toUpperCase()}` : '已登录'
})
const accountRestriction = computed(() => getAccountRestrictionView(profile.value))
const walletBalance = computed(() => {
  try {
    return formatDiamonds(walletOverview.value?.balance_diamonds ?? 0)
  } catch {
    return '--'
  }
})
const canAcceptOrders = computed(() => profile.value?.player?.can_accept_orders !== false)
const isPlayerOnline = computed(() => Boolean(profile.value?.player?.is_online))
const playerRatingText = computed(() => Number(profile.value?.player?.rating_count || 0) > 0 ? Number(profile.value?.player?.avg_rating || 0).toFixed(1) : '-')
const statusText = computed(() => {
  if (!isLoggedIn.value) return '游客模式'
  if (profile.value?.player_status === 'removed') return '陪玩资格已移除 · 普通客户保留'
  if (profile.value?.player_status === 'inactive') return '陪玩已下线 · 待重新审核'
  if (profile.value?.player_status === 'approved') return '已成为陪玩师'
  if (profile.value?.player_status === 'pending') return '申请审核中'
  if (profile.value?.player_status === 'rejected') return '申请未通过'
  return '普通用户'
})
const statusClass = computed(() => ({
  guest: !isLoggedIn.value,
  approved: profile.value?.player_status === 'approved',
  pending: profile.value?.player_status === 'pending',
  rejected: profile.value?.player_status === 'rejected'
}))
const playerActionTitle = computed(() => {
  if (!isLoggedIn.value) return '登录后申请'
  if (profile.value?.player_status === 'removed') return '陪玩资格已移除'
  if (profile.value?.player_status === 'inactive') return '申请重新审核'
  if (profile.value?.player_status === 'approved') return canAcceptOrders.value ? '抢单大厅' : '接单已暂停'
  if (profile.value?.player_status === 'pending') return '审核中'
  return '申请成为陪玩师'
})
const playerActionStatus = computed(() => {
  if (profile.value?.player_status === 'removed') return '资格已移除'
  if (profile.value?.player_status === 'inactive') return '待重新审核'
  if (profile.value?.player_status === 'approved' && !canAcceptOrders.value) return '接单已暂停'
  if (profile.value?.player_status === 'pending') return '申请审核中'
  if (profile.value?.player_status === 'rejected') return '申请未通过'
  return ''
})
const playerCenterTitle = computed(() => profile.value?.historical_player ? '历史接单与收益' : profile.value?.player_status === 'approved' ? '我的接单与评价' : playerActionTitle.value)
const playerEmptyTitle = computed(() => profile.value?.player_status === 'removed' ? '陪玩资格已移除，客户身份与历史结算保留' : profile.value?.player_status === 'inactive' ? '已下线，需重新申请审核' : profile.value?.player_status === 'pending' ? '申请审核中' : (profile.value?.player_status === 'rejected' ? '申请未通过' : '还不是陪玩师'))

function openLogin() {
  go('/pages/client/login/index')
}

function handleHeroTap() {
  if (!isLoggedIn.value) {
    openLogin()
    return
  }
  go('/pages/client/account/index')
}

async function loadWalletOverview() {
  if (!isLoggedIn.value) {
    walletOverview.value = null
    walletLoadFailed.value = false
    return
  }
  try {
    walletOverview.value = await getWalletOverview()
    walletLoadFailed.value = false
  } catch {
    walletLoadFailed.value = isLoggedIn.value && walletOverview.value === null
  }
}

function retryWalletOverview() {
  void loadWalletOverview()
}

function goWallet() {
  if (!requireLogin()) return
  go('/pages/client/wallet/index')
}

function goRecharge() {
  if (!requireLogin()) return
  if (accountRestriction.value.restricted) {
    void showAccountRestrictionModal(profile.value)
    return
  }
  go('/pages/client/recharge/index')
}

async function loadProfile() {
  const token = getStorage<string>('token')
  isLoggedIn.value = Boolean(token)
  if (!token) {
    // 审核要求：游客进入“我的”页时必须停留在可浏览页面，不能自动跳转登录形成返回循环。
    profile.value = null
    walletOverview.value = null
    walletLoadFailed.value = false
    return
  }

  try {
    profile.value = await syncClientProfile()
    return true
  } catch (error) {
    const cached = getClientProfile()
    const currentToken = getStorage<string>('token')
    if (!currentToken) {
      // 401会由请求层清除失效凭证；此处降级为游客模式，而不是再次跳回登录页。
      isLoggedIn.value = false
      profile.value = null
      walletOverview.value = null
      walletLoadFailed.value = false
      return false
    }
    profile.value = cached
    toast(getErrorMessage(error, '个人信息刷新失败'))
    return false
  }
}

async function loadPage() {
  await loadProfile()
  if (isLoggedIn.value) void loadWalletOverview()
}

async function handleManualRefresh() {
  if (refreshing.value) return
  refreshing.value = true
  try {
    if (await loadProfile()) {
      await loadWalletOverview()
      success('刷新成功')
    }
  } finally {
    refreshing.value = false
  }
}

async function togglePlayerOnline() {
  if (!profile.value?.player || onlineUpdating.value) return
  if (!canAcceptOrders.value) return toast('管理员已暂停你的接单权限')
  onlineUpdating.value = true
  try {
    const result = await updatePlayerOnlineStatus(!isPlayerOnline.value)
    profile.value = { ...profile.value, player: { ...profile.value.player, is_online: Boolean(result.is_online) } }
    setPlayerOnlineStatus(Boolean(result.is_online))
    toast(result.is_online ? '已开启接单' : '已停止接单，进入休息')
  } catch (error) {
    toast(getErrorMessage(error, '接单状态更新失败'))
  } finally {
    onlineUpdating.value = false
  }
}

function requireLogin() {
  if (isLoggedIn.value) return true
  toast('该功能需要登录，仍可继续浏览其他公开内容')
  openLogin()
  return false
}

function handlePlayerAction() {
  if (!requireLogin()) return
  if (profile.value?.player_status === 'removed') return toast('陪玩资格已移除；普通客户购买及历史结算保留，如有疑问请联系客服')
  if (profile.value?.player_status === 'approved') {
    if (!canAcceptOrders.value) {
      toast('管理员已暂停你的接单权限，请到设置页查看')
      go('/pages/client/settings/index')
      return
    }
    go('/pages/player/grab/index')
    return
  }
  if (profile.value?.player_status === 'pending') return toast('申请审核中，请等待管理员审核')
  go('/pages/player/apply/index')
}

function handlePlayerCenterAction() {
  if (!requireLogin()) return
  if (profile.value?.historical_player) return go('/pages/player/my-orders/index')
  if (profile.value?.player_status === 'approved') {
    go('/pages/player/my-orders/index')
    return
  }
  handlePlayerAction()
}

function handleService() {
  go('/pages/legal/privacy/index')
}

function handleSettings() {
  if (!requireLogin()) return
  go('/pages/client/settings/index')
}

function handleMainTabSelect(tab: MainTab) {
  if (tab === 'profile') return
  switchMainTab(tab)
}

onShow(loadPage)
function applyOwnPresence(reply: { player_id: number; presence_online: boolean }) {
  const target = (profile.value?.player ? [profile.value.player] : []).find(item => item.id === reply.player_id)
  if (target && reply.presence_online === true) target.presence_online = true
}
uni.$on('player-presence-updated', applyOwnPresence)
onUnmounted(() => uni.$off('player-presence-updated', applyOwnPresence))
</script>

<style lang="scss" scoped>
@import '@/styles/theme.scss';
.profile-page{min-height:100vh;padding:20rpx 24rpx 200rpx;box-sizing:border-box;background:var(--app-page-bg, var(--ui-soft, #f7f9fc))}
.profile-hero{position:relative;padding:32rpx 30rpx;overflow:hidden;border-radius:28rpx;background:var(--ui-gradient);box-shadow:0 20rpx 44rpx var(--ui-shadow, rgba(23,52,38,.18))}
.hero-glow{position:absolute;width:240rpx;height:240rpx;border-radius:50%;filter:blur(40rpx);opacity:.45}.hero-glow--left{left:-70rpx;top:-80rpx;background:rgba(255,255,255,.15)}.hero-glow--right{right:-80rpx;bottom:-100rpx;background:rgba(255,255,255,.12)}
.hero-top{position:relative;z-index:1;display:flex;align-items:center;gap:24rpx}.avatar-wrap{width:132rpx;height:132rpx;display:flex;align-items:center;justify-content:center;overflow:hidden;border-radius:34rpx;color:var(--ui-text, #173426);background:linear-gradient(135deg,var(--ui-gold-soft, #f3d79b),#d8a144)}.avatar-img{width:100%;height:100%}.avatar-text{font-size:54rpx;font-weight:900}.hero-info{flex:1;min-width:0}.hero-name-row{display:flex;align-items:center;justify-content:space-between;gap:10rpx}.hero-name{overflow:hidden;color:#fffaf0;font-size:40rpx;font-weight:900;text-overflow:ellipsis;white-space:nowrap}.hero-arrow{color:var(--ui-on-primary-muted);font-size:25rpx}.hero-id-row{display:flex;align-items:center;gap:12rpx;flex-wrap:wrap;margin-top:12rpx}.hero-id{color:rgba(255,255,255,.76);font-size:21rpx}.hero-status{display:flex;align-items:center;gap:7rpx;padding:5rpx 12rpx;border-radius:999rpx;color:#fff;font-size:20rpx;background:rgba(255,255,255,.16)}.status-dot{width:8rpx;height:8rpx;border-radius:50%;background:var(--ui-primary, #5fb78a)}.hero-status.guest .status-dot{background:var(--ui-gold-soft, #f3d79b)}.hero-status.rejected .status-dot{background:var(--ui-danger-fill, #ef5b5b)}
.wallet-entry-card{margin-top:22rpx;padding:24rpx 26rpx;border-radius:26rpx;background:var(--ui-surface, #fff);border:1rpx solid var(--ui-line, rgba(42,63,48,.07));box-shadow:0 12rpx 30rpx var(--ui-shadow, rgba(38,69,54,.06))}
.wallet-entry-head{display:flex;align-items:center;justify-content:space-between;gap:20rpx}.wallet-entry-eyebrow{display:block;color:var(--ui-gold, #a87520);font-size:21rpx;font-weight:900}.wallet-entry-balance{margin-top:8rpx;display:flex;align-items:baseline;gap:6rpx;color:var(--ui-text, #172116)}.wallet-entry-balance text:first-child{font-size:26rpx;font-weight:900}.wallet-entry-balance text:last-child{font-size:48rpx;line-height:1;font-weight:900}.wallet-entry-balance--error text:first-child,.wallet-entry-balance--error text:last-child{font-size:25rpx;line-height:1.4;font-weight:900;color:var(--ui-danger, #a13d35);text-decoration:underline}.wallet-entry-recharge{flex-shrink:0;padding:14rpx 30rpx;border-radius:999rpx;color:#fff;font-size:25rpx;font-weight:900;background:var(--ui-gradient);box-shadow:0 10rpx 22rpx var(--ui-shadow, rgba(31,124,75,.18))}.wallet-entry-recharge--disabled{color:var(--ui-danger, #76504d);background:var(--ui-soft, #f4d5d1);box-shadow:none}.wallet-entry-foot{margin-top:18rpx;padding-top:16rpx;display:flex;align-items:center;justify-content: flex-end;gap:16rpx;border-top:1rpx solid var(--ui-accent-line, rgba(39,61,42,.07));font-size:21rpx}.wallet-entry-foot text{color:var(--ui-accent, #1f7c4b);font-weight:900}
.guest-card,.player-summary-card,.player-card,.list-card{margin-top:22rpx;border-radius:26rpx;background:var(--ui-surface, #fff);border:1rpx solid var(--ui-line, rgba(42,63,48,.07));box-shadow:0 12rpx 30rpx var(--ui-shadow, rgba(38,69,54,.06))}.guest-card{padding:28rpx;display:grid;grid-template-columns:auto 1fr;gap:16rpx}.guest-icon{width:72rpx;height:72rpx;display:flex;align-items:center;justify-content:center;}.guest-main text{display:block}.guest-title{font-size:29rpx;font-weight:900}.guest-login-btn,.guest-browse-btn{grid-column:1/3;width:100%;height:78rpx;border-radius:22rpx;font-size:26rpx;font-weight:900}.guest-login-btn{margin-top:8rpx;color:#fff;background:var(--ui-primary, #1f7c4b)}.guest-browse-btn{color:var(--ui-muted, #5a6b5b);background:var(--ui-soft, #f6f8f4)}.guest-login-btn::after,.guest-browse-btn::after{border:none}
.player-summary-card{padding:24rpx}.card-head{display:flex;align-items:center;justify-content:space-between}.card-title{font-size:30rpx;font-weight:900}.online-toggle{display:flex;align-items:center;gap:7rpx;padding:8rpx 14rpx;border-radius:999rpx;color:var(--ui-accent, #1f7c4b);font-size:21rpx;background:var(--ui-soft, #eef8f1)}.online-toggle.off,.online-toggle.disabled{color:var(--ui-muted, #687665);background:var(--ui-soft, #f1f3ef)}.online-dot{width:8rpx;height:8rpx;border-radius:50%;background:var(--ui-primary, #5fb78a)}.online-toggle.off .online-dot,.online-toggle.disabled .online-dot{background:var(--ui-soft, #aab1a5)}.player-meta{display:flex;gap:14rpx;margin-top:16rpx;color:var(--ui-muted, #687665);font-size:22rpx}.stats-row{display:grid;grid-template-columns:repeat(3,1fr);gap:10rpx;margin-top:18rpx}.stats-row view{padding:18rpx 6rpx;border-radius:18rpx;text-align:center;background:var(--ui-soft, #f7faf4)}.stats-row text{display:block}.stats-row text:first-child{color:var(--ui-accent, #1f7c4b);font-size:34rpx;font-weight:900}.stats-row text:last-child{margin-top:5rpx;color:var(--ui-muted, #687665);font-size:20rpx}.warning-banner{margin-top:14rpx;padding:14rpx;border-radius:14rpx;color:var(--ui-danger, #8f4d35);font-size:22rpx;background:var(--ui-surface, #fff5e4)}
.quick-grid{margin-top:22rpx;display:grid;grid-template-columns:1fr 1fr;gap:14rpx}.quick-item{min-height:138rpx;display:flex;align-items:center;gap:14rpx;padding:20rpx;border-radius:22rpx;background:var(--ui-surface, #fff);border:1rpx solid var(--ui-line, rgba(42,63,48,.07))}.quick-item--primary{background:var(--ui-surface, #fffaf0);border-color:var(--ui-gold-line, rgba(216,161,68,.3))}.quick-icon{width:68rpx;height:68rpx;display:flex;align-items:center;justify-content:center;flex-shrink:0;}.quick-item view:last-child{min-width:0}.quick-item text{display:block}.quick-title{font-size:27rpx;font-weight:900}.quick-status{margin-top:5rpx;color:var(--ui-muted, #687665);font-size:20rpx;line-height:1.35}
.player-card{overflow:hidden}.player-card .card-head{padding:22rpx 26rpx;border-bottom:1rpx solid var(--ui-line, rgba(42,63,48,.07))}.refresh-link{margin:0;padding:0;color:var(--ui-accent, #1f7c4b);font-size:22rpx;background:transparent}.refresh-link::after{border:none}.player-empty{padding:38rpx 24rpx;display:flex;flex-direction:column;align-items:center;text-align:center}.empty-icon{width:88rpx;height:88rpx;display:flex;align-items:center;justify-content:center;}.empty-title{margin-top:15rpx;font-size:29rpx;font-weight:900}.apply-btn{min-width:240rpx;height:76rpx;margin-top:18rpx;border-radius:22rpx;color:#fff;font-size:26rpx;font-weight:900;background:var(--ui-primary, #1f7c4b)}.apply-btn::after{border:none}
.list-card{overflow:hidden}.list-item{min-height:104rpx;display:flex;align-items:center;gap:14rpx;padding:20rpx 24rpx;border-bottom:1rpx solid var(--ui-line, rgba(42,63,48,.07))}.list-item:last-child{border-bottom:0}.list-icon{width:56rpx;height:56rpx;display:flex;align-items:center;justify-content:center;flex-shrink:0;}.list-label{flex:1;min-width:110rpx;font-size:27rpx;font-weight:900}.chevron{width:24rpx;height:24rpx;flex-shrink:0}.entry-icon{width:48rpx;height:48rpx;display:block}.list-icon .entry-icon{width:40rpx;height:40rpx}.empty-icon .entry-icon{width:56rpx;height:56rpx}
</style>
