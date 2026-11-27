<template>
  <view :style="$appThemeStyle" class="grab-page">
    <view class="status-strip"><view class="status-dot" :class="{ live: online }"></view><view class="status-main"><text>{{ online ? '实时接单中' : '当前离线' }}</text><text>{{ online ? '每10秒自动刷新，新订单将声音和震动提醒' : '上线后才会开始接收公开订单' }}</text></view><button :disabled="onlineUpdating" @tap="toggleOnline">{{ onlineUpdating ? '同步中' : (online ? '下线' : '上线') }}</button></view>

    <view class="player-card"><image v-if="playerAvatarUrl" class="avatar" :src="playerAvatarUrl" mode="aspectFill" /><view v-else class="avatar avatar--empty">{{ player?.name?.[0] || '陪' }}</view><view class="player-main"><text class="player-name">{{ player?.name || '陪玩师' }}</text><text class="player-type">{{ player?.type_name || '陪玩' }} · ★ {{ player?.avg_rating || '5.0' }}</text></view><button class="wallet-btn" @tap="go('/pages/player/earnings/index')">收益</button></view>

    <view v-if="invitations.length" class="section invitation-section">
      <view class="section-head"><view><text>老板指定邀请</text><text>仅你本人可以接受，10分钟内有效</text></view><text class="count-chip">{{ invitations.length }}条</text></view>
      <view v-for="item in invitations" :key="item.designation_id" class="invitation-card">
        <view class="invite-top"><view><text class="invite-label">{{ item.content_mode === 'custom' ? `指定服务 · ${item.required_players}人` : (item.fulfillment_mode === 'targeted' ? '专属服务订单' : '指定邀请') }}</text><text class="order-no">{{ item.order_no }}</text></view><text class="countdown">{{ countdownText(item.designation_expires_at) }}</text></view>
        <text class="order-title">{{ serviceName(item) || '陪玩订单' }}</text>
        <view class="meta-grid"><view><text>人数</text><text>{{ item.content_mode !== 'custom' && item.fulfillment_mode === 'targeted' ? '仅本人' : `${item.current_players || 0}/${item.required_players}人` }}</text></view><view><text>{{ item.source === 'staff' ? '订单金额' : '订单钻石' }}</text><text v-if="item.source === 'staff'">¥{{ yuan(item.total_amount) }}</text><view v-else class="diamond-value"><image class="diamond-unit" :src="uiIcons.diamond" mode="aspectFit" /><text>{{ orderDiamonds(item) }}</text></view></view><view><text>服务计量</text><text>{{ item.billing_unit ? purchasedQuantity(item) : formatHours(item.booked_hours || 1) }}</text></view><view><text>订单类型</text><text>{{ item.fulfillment_mode === 'targeted' ? '指定服务' : '公开组局' }}</text></view></view>
        <text v-if="item.source === 'staff'" class="boss-note">{{ offlineReceiptText(item) }}</text>
        <text v-if="item.estimated_income_fish != null" class="boss-note">本人预计收入 {{ item.estimated_income_fish }} 鱼干</text>
        <text v-for="target in item.target_players || []" :key="target.id" class="boss-note">{{ target.name }} · {{ invitationStatusText(target.status) }}</text>
        <text v-if="item.content_mode === 'custom' ? serviceContent(item) : bossNote(item.boss_note)" class="boss-note">{{ item.content_mode === 'custom' ? '服务内容：' : '老板备注：' }}{{ item.content_mode === 'custom' ? serviceContent(item) : bossNote(item.boss_note) }}</text>
        <text v-if="!item.can_accept_designation" class="boss-note">{{ item.permission_block_reason || '当前无法接受此邀请' }}</text>
        <view class="invite-actions"><button class="decline-btn" :disabled="item.responding" @tap="decline(item)">拒绝</button><button class="accept-btn" :disabled="item.responding || !item.can_accept_designation" @tap="accept(item)">{{ item.responding ? '处理中...' : '接受指定' }}</button></view>
      </view>
    </view>

    <view class="section">
      <view class="section-head"><view><text>公开抢单大厅</text></view><button class="refresh-btn" :loading="refreshing" :disabled="refreshing" @tap="handleManualRefresh">{{ refreshing ? '刷新中' : '刷新' }}</button></view>
      <view v-if="orders.length" class="order-list"><view v-for="order in orders" :key="order.order_no" class="order-card"><view class="order-time-row"><text class="order-time-label">发布时间</text><text class="order-time-value">{{ formatPublishedAt(order.created_at) }}</text></view><text v-if="order.content_mode === 'custom'" class="order-title">{{ serviceName(order) }}</text><text v-if="order.content_mode === 'custom'" class="boss-note">订单金额 ¥{{ yuan(order.total_amount) }} · {{ purchasedQuantity(order) }} · {{ offlineReceiptText(order) }}</text><text v-if="order.estimated_income_fish != null" class="boss-note">本人预计收入 {{ order.estimated_income_fish }} 鱼干</text><view class="meta-grid order-meta-grid"><view><text>人数</text><text>{{ order.current_players || 0 }}/{{ order.required_players }}人</text></view><view><text>陪玩类型</text><text class="order-type-value">{{ orderPlayerTypeText(order) }}</text></view><view><text>{{ order.content_mode === 'custom' ? '服务' : '装备' }}</text><text>{{ serviceName(order) || '未填写' }}</text></view><view><text>{{ order.billing_unit === 'order' ? '服务计量' : '服务时长' }}</text><text>{{ order.billing_unit === 'order' ? '按单服务' : formatHours(Number(order.total_booked_hours ?? order.booked_hours ?? 0)) }}</text></view></view><view v-if="commerceRelease.orderSurchargeHallContractVerified && hallSurcharge(order)" class="surcharge-reward"><text>整单加价 {{ hallSurcharge(order)?.wholeOrderDiamonds }} 钻石</text><text>每人加价净收益 {{ hallSurcharge(order)?.netDiamonds }} 钻石等值（待结算，按要求人数均分）</text></view><text class="boss-note">{{ order.content_mode === 'custom' ? '服务内容：' : '老板备注：' }}{{ order.content_mode === 'custom' ? serviceContent(order) : (bossNote(order.boss_note) || '无') }}</text><button class="grab-btn" :disabled="order.grabbing || !order.can_grab" @tap="grab(order)">{{ order.grabbing ? '抢单中...' : '立即抢单' }}</button></view></view>
      <view v-else class="empty-card">{{ emptyReason }}</view>
    </view>

    <view v-if="kookNotice" class="empty-card">{{ kookNotice }}</view>
    <view class="footer-actions"><button @tap="go('/pages/player/kook-binding/index')">接单通知 · KOOK</button></view>
    <view class="footer-actions"><button @tap="go('/pages/player/my-orders/index')">我的订单</button><button @tap="handleLogout">退出登录</button></view>
  </view>
</template>

<script setup lang="ts">
import { uiIcons } from '@/utils/uiIcons'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { onHide, onShow, onLoad, onUnload } from '@dcloudio/uni-app'
import { getEntry } from '@/api/kook'
import { parseKookIntent, interpretEntry } from '@/utils/kookIntent'
import { acceptDesignation, declineDesignation, getAvailableOrders, getAvailableOrdersSummary, getCurrentPlayer, getDesignationInvitations, grabOrder as apiGrabOrder, logoutPlayer, updatePlayerOnlineStatus, type AvailableOrdersSummary, type DesignationInvitation } from '@/api/player'
import { getPlayerTypes, type PlayerType } from '@/api/boss'
import { getStorage, removeStorage, SESSION_CHANGED_EVENT } from '@/utils/storage'
import { SESSION_EXPIRED_EVENT } from '@/utils/sessionExpiry'
import { confirm, getErrorMessage, success, toast } from '@/utils/feedback'
import { go, replace } from '@/utils/nav'
import { getClientProfile, isApprovedPlayer, normalizeAvatarUrl, setPlayerOnlineStatus, getPlayerOnlineStatus } from '@/utils/client'
import { diamondsFrom, formatDiamonds } from '@/utils/diamonds'
import { formatHours } from '@/utils/format'
import { createOrderAlert } from '@/utils/orderAlert'
import { hallSurcharge } from '@/utils/surchargePresentation'
import { commerceRelease } from '@/utils/commerceRelease'
import { serviceName, serviceContent, offlineReceiptText, purchasedQuantity, yuan, invitationStatusText } from '@/utils/staffCustomOrder'

const kookNotice = ref('')
let kookGeneration = 0, kookVisible = true
let kookOwner = String(getStorage<string>('token') || '')
function clearKookNotice() { kookGeneration++; kookNotice.value = ''; kookOwner = String(getStorage<string>('token') || '') }
function expireKookNotice(scope: string) { if (scope === 'token') clearKookNotice() }
uni.$on(SESSION_CHANGED_EVENT, clearKookNotice)
uni.$on(SESSION_EXPIRED_EVENT, expireKookNotice)
function disposeKookNotice() { kookVisible = false; clearKookNotice(); uni.$off(SESSION_CHANGED_EVENT, clearKookNotice); uni.$off(SESSION_EXPIRED_EVENT, expireKookNotice) }
onUnload(disposeKookNotice)
onLoad(async (options) => {
  clearKookNotice()
  const generation = kookGeneration, owner = kookOwner
  const current = () => kookVisible && generation === kookGeneration && owner === String(getStorage<string>('token') || '')
  if (!options?.kook_intent) return
  const intent = parseKookIntent(options.kook_intent)
  if (!intent) { kookNotice.value = '通知链接无效，请查看大厅最新订单'; return }
  if (!getStorage<string>('token')) { kookNotice.value = '请先微信登录，再重新打开KOOK通知链接'; return }
  try {
    const result = interpretEntry(await getEntry(intent))
    if (!current()) return
    kookNotice.value = result.orderNo ? `${result.message}（${result.orderNo}）` : result.message
  } catch { if (current()) kookNotice.value = '通知解析暂不可用，请在大厅核对最新订单' }
})
const player = ref<any>(null)
const orders = ref<any[]>([])
const invitations = ref<Array<DesignationInvitation & { responding?: boolean }>>([])
const visibilitySummary = ref<AvailableOrdersSummary | null>(null)
const playerTypes = ref<PlayerType[]>([])
const online = ref(getPlayerOnlineStatus())
const onlineUpdating = ref(false)
const refreshing = ref(false)
const now = ref(Date.now())
const orderAlert = createOrderAlert()
const seenOrderKeys = new Set<string>()
let orderSnapshotReady = false
let pageVisible = true
let refreshTimer: ReturnType<typeof setInterval> | null = null
let clockTimer: ReturnType<typeof setInterval> | null = null

const playerAvatarUrl = computed(() => { const profile = getClientProfile(); return normalizeAvatarUrl(player.value?.avatar_url || player.value?.avatarUrl || profile?.avatar_url || profile?.avatarUrl) })
const emptyReason = computed(() => !online.value ? '当前已下线，上线后才会接收公开订单。' : (visibilitySummary.value?.message || '当前确实没有公开待接订单。'))
function orderDiamonds(item: any) { try { return formatDiamonds(diamondsFrom(item.total_amount_diamonds ?? item.total_price_per_hour_diamonds, item.total_amount || item.total_price_per_hour || 0)) } catch { return '--' } }
function bossNote(value: string | null | undefined) { return String(value || '').split(/\r?\n/).map(line => line.trim()).filter(line => line && !/^(规格：|基础规格：|指定陪玩：|指定陪玩等级计价：|指定后预计价格：|购买数量：|合并结算商品：)/.test(line)).join('\n') }
function orderPlayerTypeText(order: any) { const ids = Array.from(new Set((Array.isArray(order?.designated_type_ids) ? order.designated_type_ids : []).map((id: unknown) => Number(id || 0)).filter((id: number) => id > 0))); if (!ids.length) return '不限类型'; const typeMap = new Map(playerTypes.value.map(item => [Number(item.id), item.name])); const names = ids.map(id => typeMap.get(id)).filter(Boolean); return names.length ? names.join('、') : '指定类型' }
function pad(value: number) { return String(value).padStart(2, '0') }
function formatPublishedAt(value: string | null | undefined) { if (!value) return '时间未知'; const publishedAt = new Date(value); const timestamp = publishedAt.getTime(); if (Number.isNaN(timestamp)) return '时间未知'; const diffSeconds = Math.max(0, Math.floor((now.value - timestamp) / 1000)); if (diffSeconds < 60) return '刚刚发布'; if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)}分钟前`; const current = new Date(now.value); const timeText = `${pad(publishedAt.getHours())}:${pad(publishedAt.getMinutes())}`; const todayStart = new Date(current.getFullYear(), current.getMonth(), current.getDate()).getTime(); const publishedDayStart = new Date(publishedAt.getFullYear(), publishedAt.getMonth(), publishedAt.getDate()).getTime(); const dayDiff = Math.round((todayStart - publishedDayStart) / 86400000); if (dayDiff === 0) return `今天 ${timeText}`; if (dayDiff === 1) return `昨天 ${timeText}`; if (publishedAt.getFullYear() === current.getFullYear()) return `${pad(publishedAt.getMonth() + 1)}-${pad(publishedAt.getDate())} ${timeText}`; return `${publishedAt.getFullYear()}-${pad(publishedAt.getMonth() + 1)}-${pad(publishedAt.getDate())} ${timeText}` }
function countdownText(value: string) { const diff = Math.max(0, Math.floor((new Date(value).getTime() - now.value) / 1000)); if (!diff) return '即将超时'; return `${Math.floor(diff / 60)}:${String(diff % 60).padStart(2, '0')}后超时` }
function stopRefresh() { if (refreshTimer) clearInterval(refreshTimer); refreshTimer = null }
function checkNewOrderAlert(inviteList: DesignationInvitation[], publicOrders: any[]) { const inviteKeys = (inviteList || []).map(item => `invite:${item.designation_id}`); const publicKeys = online.value ? (publicOrders || []).map(item => `order:${item.order_no}`) : []; const nextKeys = [...inviteKeys, ...publicKeys]; const hasNewInvitation = orderSnapshotReady && inviteKeys.some(key => !seenOrderKeys.has(key)); const hasNewPublicOrder = orderSnapshotReady && publicKeys.some(key => !seenOrderKeys.has(key)); nextKeys.forEach(key => seenOrderKeys.add(key)); orderSnapshotReady = true; if (!pageVisible || (!hasNewInvitation && !hasNewPublicOrder)) return; orderAlert.notify(); toast(hasNewInvitation ? '收到新的指定邀请' : '有新的公开订单') }
async function refreshAll() { try { const [inviteList, publicOrders, summary] = await Promise.all([getDesignationInvitations(), getAvailableOrders(), getAvailableOrdersSummary()]); checkNewOrderAlert(inviteList || [], publicOrders || []); invitations.value = (inviteList || []).map(item => ({ ...item, responding: false })); orders.value = (publicOrders || []).map(item => ({ ...item, grabbing: false })); visibilitySummary.value = summary; return true } catch (error) { toast(getErrorMessage(error, '订单刷新失败')); return false } }
async function handleManualRefresh() { if (refreshing.value) return; refreshing.value = true; try { if (await refreshAll()) success('刷新成功') } finally { refreshing.value = false } }
async function startRefresh() { await refreshAll(); stopRefresh(); refreshTimer = setInterval(refreshAll, 10000) }
async function accept(item: DesignationInvitation & { responding?: boolean }) {
  const token = getStorage<string>('token'), generation = kookGeneration
  const current = () => pageVisible && token && getStorage<string>('token') === token && generation === kookGeneration
  const live = () => invitations.value.find(value => value.designation_id === item.designation_id && value.order_no === item.order_no)
  if (!current() || !live()?.can_accept_designation || live()?.responding) return
  const direct = item.fulfillment_mode === 'targeted'
  const prompt = item.content_mode === 'custom' ? `本人接受这份指定邀请吗？\n服务：${serviceName(item)}\n共${item.required_players}人，接受后仍需本人入房、确认开打。` : (direct ? `接受专属服务订单吗？\n套餐：${item.package_name}\n订单已支付，确认后即可开始服务。` : `接受老板指定邀请吗？\n套餐：${item.package_name}`)
  if (!(await confirm(prompt, '接受指定')) || !current() || !live()?.can_accept_designation || live()?.responding) return
  const invitation = live()!; invitation.responding = true
  try { await acceptDesignation(item.order_no); if (!current()) return; success('已接受指定邀请'); await refreshAll(); if (current()) go('/pages/player/order-detail/index', { orderNo: item.order_no }) }
  catch (error) { if (current()) toast(getErrorMessage(error, '接受指定失败')) }
  finally { invitation.responding = false }
}
async function decline(item: DesignationInvitation & { responding?: boolean }) { const direct = item.fulfillment_mode === 'targeted'; if (!(await confirm(direct ? '拒绝后该专属订单会取消并进入退款流程，确定拒绝吗？' : '拒绝后该名额会立即转为公开抢单，确定拒绝吗？', '拒绝指定'))) return; item.responding = true; try { await declineDesignation(item.order_no); success(direct ? '已拒绝，订单将进入退款流程' : '已拒绝，名额转为公开抢单'); await refreshAll() } catch (error) { toast(getErrorMessage(error, '拒绝指定失败')) } finally { item.responding = false } }
async function grab(order: any) { if (!order.can_grab || order.grabbing) return; if (!(await confirm('确定抢这个公开订单吗？'))) return; order.grabbing = true; try { await apiGrabOrder(order.order_no, player.value.id); success('抢单成功'); await refreshAll(); go('/pages/player/order-detail/index', { orderNo: order.order_no }) } catch (error) { toast(getErrorMessage(error, '抢单失败')) } finally { order.grabbing = false } }
async function toggleOnline() { if (onlineUpdating.value) return; onlineUpdating.value = true; try { const result = await updatePlayerOnlineStatus(!online.value); online.value = Boolean(result.is_online); setPlayerOnlineStatus(online.value); if (online.value) { void orderAlert.prepare(); await startRefresh() } else { stopRefresh(); await refreshAll() }; toast(online.value ? '已上线，开始接单' : '已离线，指定邀请仍可查看') } catch (error) { toast(getErrorMessage(error, '在线状态更新失败')) } finally { onlineUpdating.value = false } }
async function handleLogout() { if (!(await confirm('确定退出登录吗？'))) return; try { await logoutPlayer() } catch {}; setPlayerOnlineStatus(false); removeStorage('token'); removeStorage('player'); replace('/pages/client/login/index') }
onShow(() => { kookVisible = true; if (kookOwner !== String(getStorage<string>('token') || '')) clearKookNotice(); pageVisible = true; void orderAlert.prepare() })
onHide(() => { kookVisible = false; clearKookNotice(); pageVisible = false })
onMounted(async () => { if (!(await isApprovedPlayer())) { toast('陪玩资格不可用，请返回个人中心查看当前状态'); go('/pages/client/profile/index'); return }; if (!getStorage<string>('token')) { replace('/pages/client/login/index'); return }; try { player.value = await getCurrentPlayer(); online.value = Boolean(player.value?.is_online); setPlayerOnlineStatus(online.value) } catch { player.value = getStorage<any>('player') }; if (!player.value) { toast('当前陪玩资格不可用，请刷新个人中心查看状态'); replace('/pages/client/profile/index'); return }; try { playerTypes.value = await getPlayerTypes() } catch { playerTypes.value = [] }; void orderAlert.prepare(); await startRefresh(); clockTimer = setInterval(() => { now.value = Date.now() }, 1000) })
onUnmounted(() => { disposeKookNotice(); stopRefresh(); if (clockTimer) clearInterval(clockTimer); orderAlert.destroy() })
</script>

<style lang="scss" scoped>
.grab-page { min-height: 100vh; padding: 22rpx 24rpx 180rpx; box-sizing: border-box; color: var(--ui-text, #172116); background: radial-gradient(circle at 10% 0%, rgba(216,161,68,.12), transparent 30%), radial-gradient(circle at 90% 12%, var(--ui-accent-soft, rgba(47,155,99,.12)), transparent 30%), var(--ui-soft, #f7f3ea); }
.status-strip, .player-card, .section, .order-card, .invitation-card, .empty-card { border-radius: 28rpx; background: var(--ui-surface, rgba(255,255,255,.97)); border: 1rpx solid var(--ui-accent-line, rgba(39,61,42,.08)); box-shadow: 0 12rpx 30rpx var(--ui-shadow, rgba(39,61,42,.06)); }
.status-strip { display: flex; align-items: center; gap: 14rpx; padding: 20rpx 22rpx; }.status-dot { width: 16rpx; height: 16rpx; flex-shrink: 0; border-radius: 50%; background: var(--ui-soft, #aab1a5); }.status-dot.live { background: var(--ui-primary, #2f9b63); box-shadow: 0 0 0 8rpx var(--ui-shadow, rgba(47,155,99,.12)); }.status-main { flex: 1; min-width: 0; }.status-main text { display: block; }.status-main text:first-child { font-size: 25rpx; font-weight: 900; }.status-main text:last-child { margin-top: 4rpx; color: var(--ui-muted, #879083); font-size: 20rpx; }.status-strip button, .wallet-btn, .refresh-btn { min-width: 104rpx; height: 58rpx; margin: 0; padding: 0 16rpx; border-radius: 999rpx; color: var(--ui-accent, #1f7c4b); font-size: 22rpx; font-weight: 900; background: var(--ui-soft, #eef8f1); }.status-strip button::after, .wallet-btn::after, .refresh-btn::after, .footer-actions button::after, .invite-actions button::after, .grab-btn::after { border: none; }
.player-card { margin-top: 20rpx; padding: 24rpx; display: flex; align-items: center; gap: 16rpx; color: #fff; background: var(--ui-gradient); }.avatar { width: 88rpx; height: 88rpx; flex-shrink: 0; border-radius: 26rpx; }.avatar--empty { display: flex; align-items: center; justify-content: center; color: var(--ui-text, #173426); font-size: 36rpx; font-weight: 900; background: var(--ui-gold-soft, #f3d79b); }.player-main { flex: 1; min-width: 0; }.player-main text { display: block; }.player-name { font-size: 32rpx; font-weight: 900; }.player-type { margin-top: 6rpx; color: rgba(255,255,255,.76); font-size: 22rpx; }.wallet-btn { color: #fff; background: rgba(255,255,255,.14); }
.section { margin-top: 22rpx; padding: 24rpx; }.invitation-section { border-color: var(--ui-gold-line, rgba(216,161,68,.24)); background: linear-gradient(180deg, var(--ui-surface, #fffaf0), var(--ui-surface, #fff)); }.section-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16rpx; margin-bottom: 18rpx; }.section-head > view { flex: 1; min-width: 0; }.section-head text { display: block; }.section-head > view > text:first-child { font-size: 30rpx; font-weight: 900; }.section-head > view > text:nth-child(2) { margin-top: 5rpx; color: var(--ui-muted, #879083); font-size: 21rpx; }.count-chip, .invite-label { padding: 7rpx 12rpx; border-radius: 999rpx; color: var(--ui-gold, #a87520); font-size: 20rpx; font-weight: 900; background: var(--ui-soft, #fff3d4); }
.invitation-card, .order-card { margin-top: 14rpx; padding: 20rpx; box-shadow: none; }.invitation-card { border-color: var(--ui-gold-line, rgba(216,161,68,.20)); }.invite-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 16rpx; }.invite-top > view { flex: 1; min-width: 0; }.invite-label, .order-no { display: block; }.order-no { margin-top: 6rpx; color: var(--ui-muted, #9aa197); font-size: 19rpx; font-family: monospace; word-break: break-all; }.countdown { color: var(--ui-gold, #a87520); font-size: 22rpx; font-weight: 900; }.order-title { display: block; margin-top: 16rpx; font-size: 29rpx; font-weight: 900; }.order-time-row { display: flex; align-items: center; justify-content: space-between; gap: 16rpx; margin-bottom: 12rpx; padding: 0 2rpx; }.order-time-label { color: var(--ui-muted, #879083); font-size: 20rpx; }.order-time-value { color: var(--ui-accent, #1f7c4b); font-size: 22rpx; font-weight: 900; }.meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10rpx; margin-top: 16rpx; }.order-meta-grid { margin-top: 0; }.meta-grid view { padding: 14rpx; border-radius: 16rpx; background: var(--ui-soft, #f7faf4); }.meta-grid text { display: block; }.meta-grid text:first-child { color: var(--ui-muted, #879083); font-size: 19rpx; }.meta-grid text:last-child { margin-top: 5rpx; font-size: 24rpx; font-weight: 900; }.order-type-value { color: var(--ui-accent, #1f7c4b); }.boss-note { display: block; margin-top: 14rpx; padding: 14rpx; border-radius: 14rpx; color: var(--ui-muted, #687665); font-size: 21rpx; line-height: 1.5; white-space: pre-wrap; background: var(--ui-soft, #f7f7f2); }.invite-actions { display: grid; grid-template-columns: 1fr 2fr; gap: 12rpx; margin-top: 16rpx; }.invite-actions button, .grab-btn { height: 72rpx; margin: 0; border-radius: 999rpx; font-size: 25rpx; font-weight: 900; }.decline-btn { color: var(--ui-danger, #a13d35); background: var(--ui-surface, #fff0ed); }.accept-btn, .grab-btn { color: #fff; background: var(--ui-gradient); }.grab-btn { width: 100%; margin-top: 16rpx; }.empty-card { padding: 50rpx 20rpx; color: var(--ui-muted, #879083); text-align: center; line-height:1.6; box-shadow: none; }.footer-actions { position: fixed; left: 24rpx; right: 24rpx; bottom: calc(24rpx + env(safe-area-inset-bottom)); display: grid; grid-template-columns: 1fr 1fr; gap: 14rpx; }.footer-actions button { height: 76rpx; border-radius: 999rpx; color: var(--ui-text, #172116); font-size: 25rpx; font-weight: 900; background: var(--ui-surface, rgba(255,255,255,.98)); box-shadow: 0 10rpx 26rpx var(--ui-shadow, rgba(39,61,42,.10)); }
</style>

<style scoped>
.diamond-value.diamond-value { display: inline-flex; align-items: center; gap: 4rpx; vertical-align: middle; padding: 0; border-radius: 0; background: transparent; }
.diamond-value.diamond-value > text { display: inline; color: inherit; font-size: inherit; font-weight: inherit; margin: 0; }
.diamond-unit, .diamond-value .diamond-unit { display: inline-block; width: 26rpx; height: 26rpx; flex-shrink: 0; vertical-align: middle; border-radius: 0; }
.meta-grid .diamond-value { margin-top: 5rpx; font-size: 24rpx; font-weight: 900; }
.surcharge-reward { display:flex; flex-direction:column; gap:5rpx; margin-top:14rpx; padding:14rpx; border-radius:16rpx; background:var(--ui-soft, #eef8f1); color:var(--ui-accent, #1f7c4b); font-size:23rpx; font-weight:800; }
</style>
