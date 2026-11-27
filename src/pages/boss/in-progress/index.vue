<template>
  <view :style="$appThemeStyle" class="progress-page" v-if="!staffRedirected">
    <button v-if="orderNo" size="mini" @tap="openOrderComplaint">投诉/售后 · 平台反馈</button>
    <OrderSurchargeHost v-if="orderInfo && orderNo" :order-no="orderNo" />
    <view class="status-bar" :class="{ 'status-bar--replacement': replacementActive }"><view class="live-dot" :class="{ waiting: orderInfo?.status === '待开打', danger: replacementActive }"></view><view class="status-copy"><text>{{ statusTitle }}</text><text>{{ statusSub }}</text></view><text class="live-tag">{{ orderInfo?.status || '加载中' }}</text></view>

    <view class="hero-card"><text class="hero-title">{{ heroTitle }}</text><view class="timer-card" :class="{ 'timer-card--replacement': replacementActive }"><text>{{ orderInfo?.status === '待开打' ? '当前阶段' : '服务时长' }}</text><text>{{ orderInfo?.status === '待开打' ? '等待开打' : duration }}</text><text>{{ durationStatus }}</text></view><view class="hero-meta"><view><text>订单号</text><text>{{ orderNo || '加载中' }}</text></view><view><text>开始时间</text><text>{{ startTimeText }}</text></view></view></view>

    <view v-if="orderInfo?.paid" class="amount-card"><view><text>累计已支付钻石</text><view class="paid-amount"><image class="diamond-unit" :src="uiIcons.diamondLight" mode="aspectFit" /><text>{{ diamond(totalPaidDiamonds) }}</text></view><text>主订单 💎{{ diamond(paidDiamonds) }} · 续单 💎{{ diamond(renewalPaidDiamonds) }}</text></view><view class="shield"><image class="shield-diamond" :src="uiIcons.diamondLight" mode="aspectFit" /></view></view>

    <OrderReplacementCard v-if="orderInfo" :order-no="orderNo" :replacement="orderInfo?.replacement" @updated="checkOrder" />

    <view v-if="orderInfo && canShowRenewal" class="card renewal-card">
      <view class="card-head"><view><text class="card-title">继续续单</text></view><text class="renewal-count">已续 {{ orderInfo.renewal_count || 0 }} 次</text></view>
      <view class="renewal-summary"><view><text>原服务</text><text>{{ originalHoursText }}</text></view><view><text>已续时长</text><text>{{ renewalHoursText }}</text></view><view><text>累计时长</text><text>{{ totalHoursText }}</text></view></view>
      <view v-if="orderInfo.pending_renewal_order_no" class="pending-renewal"><view><text>存在待支付续单</text><text>{{ orderInfo.pending_renewal_order_no }}</text></view><button class="continue-pay-btn" @tap="continueRenewalPayment">继续支付</button></view>
      <template v-else>
        <text class="renewal-label">选择续单份数</text>
        <view class="unit-options"><view v-for="unit in renewalOptions" :key="unit" class="unit-option" :class="{ active: renewalUnits === unit }" @tap="renewalUnits = unit"><text>{{ unit }}份</text><text>+{{ formatHours(baseHours * unit) }}</text></view></view>
        <view class="renewal-price-row"><view><text>本次增加</text><text>{{ formatHours(baseHours * renewalUnits) }}</text></view><view><text>续单钻石</text><view class="diamond-value"><image class="diamond-unit" :src="uiIcons.diamond" mode="aspectFit" /><text>{{ diamond(renewalDiamonds) }}</text></view></view></view>
        <button class="renewal-btn" :disabled="renewing || !orderInfo.can_renew" @tap="handleRenewal">{{ renewing ? '正在创建续单...' : `立即续单 💎${diamond(renewalDiamonds)}` }}</button>
        <text v-if="!orderInfo.can_renew" class="renewal-tip">当前暂不能续单，请刷新状态或先处理待支付续单。</text>
      </template>
      <view v-if="paidRenewals.length" class="renewal-history"><text class="renewal-history-title">续单记录</text><view v-for="item in paidRenewals" :key="item.order_no" class="renewal-history-row"><text>第{{ item.renewal_index }}次 · +{{ formatHours(Number(item.booked_hours || 0)) }}</text><view class="diamond-value"><image class="diamond-unit" :src="uiIcons.diamond" mode="aspectFit" /><text>{{ renewalItemDiamonds(item) }} · {{ item.status }}</text></view></view></view>
    </view>

    <view v-if="orderInfo" class="card">
      <view class="card-head"><view><text class="card-title">服务阵容与入房状态</text></view><button class="mini-btn" :loading="refreshing" :disabled="refreshing" @tap="handleManualRefresh">{{ refreshing ? '刷新中' : '刷新' }}</button></view>
      <scroll-view scroll-x class="player-track" show-scrollbar="false"><view v-for="player in orderInfo.players" :key="player.id" class="player-card"><image v-if="player.avatar_url" class="player-avatar" :src="player.avatar_url" mode="aspectFill" /><view v-else class="player-avatar player-avatar--empty">{{ player.name?.[0] || '陪' }}</view><view class="player-main"><text>{{ player.name }}</text><text>{{ player.type_name || '陪玩' }}</text><text class="entry-text" :class="`entry-${player.room_join_status || 'pending'}`">{{ playerRoomText(player) }}</text></view></view><view v-for="slot in missingSlots" :key="`missing-${slot}`" class="player-card player-card--missing"><view class="player-avatar player-avatar--empty">+</view><view class="player-main"><text>补位中</text><text>{{ replacementActive ? '等待新陪玩' : '等待接单' }}</text></view></view></scroll-view>
      <view v-if="overduePlayers.length" class="entry-alert"><text>{{ overduePlayers.length }}位陪玩存在入房超时记录</text><text>该记录由管理员结合实际情况核实。</text></view>
    </view>

    <view v-if="orderInfo" class="card detail-card">
      <view class="card-head"><view><text class="card-title">订单信息</text></view><text class="order-status">{{ orderInfo.status }}</text></view>
      <view class="info-row"><text>套餐</text><text>{{ orderInfo.package_name_raw || orderInfo.package_name || '待确认' }}</text></view><view v-if="orderInfo.spec_display_name || orderInfo.spec_name" class="info-row"><text>规格</text><text>{{ orderInfo.spec_display_name || orderInfo.spec_name }}</text></view><view v-if="orderInfo.game_id_raw || orderInfo.game_id" class="info-row"><text>游戏ID/队伍码</text><text>{{ orderInfo.game_id_raw || orderInfo.game_id }}</text></view><view v-if="orderInfo.kook_room_number" class="info-row kook-row" @tap="copyRoom"><text>KOOK房间号</text><text>{{ orderInfo.kook_room_number }} · 复制</text></view><view class="info-row"><text>原预订时长</text><text>{{ originalHoursText }}</text></view><view class="info-row"><text>累计服务时长</text><text>{{ totalHoursText }}</text></view><view class="info-row"><text>主订单钻石</text><view class="diamond-value"><image class="diamond-unit" :src="uiIcons.diamond" mode="aspectFit" /><text>{{ diamond(paidDiamonds) }}</text></view></view>
    </view>

    <view v-if="orderInfo" class="card flow-card"><text class="card-title standalone-title">订单流程</text><view class="flow-list"><view class="flow-item done"><text>✓</text><view><text>1. 派单</text><text>订单已发布到抢单大厅</text></view></view><view class="flow-item" :class="stepClass('接单')"><text>{{ stepIcon('接单', '2') }}</text><view><text>2. 接单</text><text>{{ orderInfo.players?.length || 0 }}/{{ orderInfo.required_players }} 位陪玩已就位</text></view></view><view class="flow-item" :class="stepClass('付款')"><text>{{ stepIcon('付款', '3') }}</text><view><text>3. 钻石支付</text><text>{{ orderInfo.paid ? `已支付 💎${diamond(paidDiamonds)}` : '等待老板付款' }}</text></view></view><view class="flow-item" :class="stepClass('开打')"><text>{{ stepIcon('开打', '4') }}</text><view><text>4. 开打</text><text>{{ replacementActive ? '陪玩退出，正在处理补位' : orderInfo.status === '待开打' ? '等待陪玩确认开打' : orderInfo.status === '进行中' ? duration : '等待前序步骤完成' }}</text></view></view><view class="flow-item" :class="stepClass('完成')"><text>{{ stepIcon('完成', '5') }}</text><view><text>5. 完成</text><text>{{ orderInfo.status === '已完成' ? '服务已完成' : '服务结束后完成订单' }}</text></view></view></view></view>

    <view class="footer-actions"><button class="ghost-btn" @tap="goMain('home')">返回首页</button><button class="primary-btn" :loading="refreshing" :disabled="refreshing" @tap="handleManualRefresh">{{ refreshing ? '刷新中' : '刷新状态' }}</button><button v-if="orderInfo?.status === '待支付'" class="primary-btn wide" @tap="goPayment">去支付 💎{{ diamond(paidDiamonds) }}</button></view>
  </view>
</template>

<script setup lang="ts">
import OrderSurchargeHost from '@/components/orders/OrderSurchargeHost.vue'
import { uiIcons } from '@/utils/uiIcons'
function openOrderComplaint() { uni.navigateTo({ url: `/pages/client/complaints/create?order_no=${encodeURIComponent(orderNo.value)}` }) }
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { onLoad, onShow, onHide, onUnload } from '@dcloudio/uni-app'
import { getStorage, SESSION_CHANGED_EVENT } from '@/utils/storage'
import { SESSION_EXPIRED_EVENT } from '@/utils/sessionExpiry'
import OrderReplacementCard from '@/components/OrderReplacementCard.vue'
import { createRenewal, getOrder } from '@/api/boss'
import { diamondsFrom, formatDiamonds } from '@/utils/diamonds'
import { formatDateTime as formatDateTimeValue, formatDuration } from '@/utils/format'
import { replace, relaunch } from '@/utils/nav'
import { confirm, getErrorMessage, success, toast } from '@/utils/feedback'

const orderNo = ref('')
const orderInfo = ref<any>(null)
const staffRedirected = ref(false)
const duration = ref('00:00:00')
const renewalUnits = ref(1)
const renewing = ref(false)
const refreshing = ref(false)
const now = ref(Date.now())
const renewalOptions = [1, 2, 3]
let orderTimer: ReturnType<typeof setInterval> | null = null
let durationTimer: ReturnType<typeof setInterval> | null = null
let readGeneration = 0, pageVisible = true, mounted = false

const replacementActive = computed(() => Boolean(orderInfo.value?.replacement?.active))
const missingSlots = computed(() => Array.from({ length: Math.max(0, Number(orderInfo.value?.required_players || 0) - Number(orderInfo.value?.players?.length || 0)) }, (_, index) => index))
const startTimeText = computed(() => formatOrderTime(orderInfo.value?.start_time))
const baseHours = computed(() => Math.max(.5, Number(orderInfo.value?.booked_hours || 1)))
const paidDiamonds = computed(() => orderInfo.value ? diamondsFrom(orderInfo.value.total_amount_diamonds ?? orderInfo.value.total_price_per_hour_diamonds, orderInfo.value.total_amount || orderInfo.value.total_price_per_hour || 0) : 0)
const renewalPaidDiamonds = computed(() => orderInfo.value ? diamondsFrom(orderInfo.value.renewal_paid_amount_diamonds, orderInfo.value.renewal_paid_amount || 0) : 0)
const totalPaidDiamonds = computed(() => paidDiamonds.value + renewalPaidDiamonds.value)
const renewalDiamonds = computed(() => paidDiamonds.value * renewalUnits.value)
const originalHoursText = computed(() => formatHours(Number(orderInfo.value?.booked_hours || 0)))
const renewalHoursText = computed(() => formatHours(Number(orderInfo.value?.renewal_booked_hours || 0)))
const totalHoursText = computed(() => formatHours(Number(orderInfo.value?.total_booked_hours ?? orderInfo.value?.booked_hours ?? 0)))
const paidRenewals = computed(() => (orderInfo.value?.renewals || []).filter((item: any) => item.paid))
const overduePlayers = computed(() => (orderInfo.value?.players || []).filter((item: any) => ['overdue', 'late_confirmed'].includes(item.room_join_status)))
const canShowRenewal = computed(() => !replacementActive.value && ['待开打', '进行中'].includes(orderInfo.value?.status) && orderInfo.value?.order_type !== 'renewal')
const statusTitle = computed(() => replacementActive.value ? '陪玩已退出，正在处理' : orderInfo.value?.status === '待开打' ? '付款完成，等待开打' : '服务正在进行中')
const statusSub = computed(() => replacementActive.value ? (orderInfo.value?.replacement?.mode === 'targeted' ? '请重新指定或选择转为公开补位' : '空缺名额已进入抢单大厅') : orderInfo.value?.status === '待开打' ? '陪玩填写房间号并确认开打后开始计时' : '请保持游戏内在线，订单状态会自动刷新')
const heroTitle = computed(() => replacementActive.value ? '原订单保留，等待补齐阵容' : orderInfo.value?.status === '待开打' ? '队伍已就位，准备开打' : '服务进行中')
const durationStatus = computed(() => replacementActive.value ? '补位处理中' : orderInfo.value?.status === '待开打' ? '已付款 · 等待陪玩操作' : orderInfo.value?.is_paused ? '已暂停' : orderInfo.value?.timer_started_at ? '服务中' : '等待开始')

function diamond(value: unknown) { try { return formatDiamonds(value ?? 0) } catch { return '--' } }
function renewalItemDiamonds(item: any) { try { return formatDiamonds(diamondsFrom(item.total_amount_diamonds, item.total_amount || 0)) } catch { return '--' } }
function formatOrderTime(value?: string) { return value ? formatDateTimeValue(value) : '待确认' }
function formatHours(value: number) { const hours = Number(value || 0); return Number.isInteger(hours) ? `${hours}小时` : `${hours.toFixed(1)}小时` }
function playerRoomText(player: any) { const status = player.room_join_status || 'pending'; if (status === 'confirmed') return '已进入房间'; if (status === 'late_confirmed') return '超时后已进入'; if (status === 'overdue') return '进入房间已超时'; if (status === 'waived') return '管理员已免除'; if (!player.room_join_deadline) return '等待进入房间'; const seconds = Math.max(0, Math.floor((new Date(player.room_join_deadline).getTime() - now.value) / 1000)); return seconds ? `入房 ${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}` : '进入房间已超时' }
function updateDuration() { now.value = Date.now(); if (!orderInfo.value?.timer_started_at) { duration.value = orderInfo.value?.status === '待开打' ? '等待开打' : '00:00:00'; return }; const start = new Date(orderInfo.value.timer_started_at).getTime(); const end = orderInfo.value.end_time ? new Date(orderInfo.value.end_time).getTime() : orderInfo.value.is_paused && orderInfo.value.last_paused_at ? new Date(orderInfo.value.last_paused_at).getTime() : now.value; duration.value = formatDuration(Math.max(0, Math.floor((end - start) / 1000) - (orderInfo.value.paused_duration || 0))) }
function stepRank(status: string) { return ({ '待接单': 1, '待支付': 2, '待开打': 3, '进行中': 4, '已完成': 5 } as Record<string, number>)[status] || 0 }
function targetRank(step: string) { return ({ '接单': 2, '付款': 3, '开打': 4, '完成': 5 } as Record<string, number>)[step] || 0 }
function stepClass(step: string) { const current = stepRank(orderInfo.value?.status); const target = targetRank(step); if (current > target || (step === '完成' && current === 5)) return 'done'; if (current === target || (step === '接单' && current === 1)) return 'active'; return '' }
function stepIcon(step: string, fallback: string) { return stepClass(step) === 'done' ? '✓' : fallback }
async function checkOrder() {
  const token = getStorage<string>('token'), no = orderNo.value
  if (!token || !no || !pageVisible || staffRedirected.value) return false
  const generation = ++readGeneration
  const current = () => pageVisible && generation === readGeneration && getStorage<string>('token') === token && orderNo.value === no && !staffRedirected.value
  try {
    const res = await getOrder(no)
    if (!current()) return false
    if (res.source === 'staff' || res.payment_method === 'staff_offline') { staffRedirected.value = true; orderInfo.value = null; stopTimers(); replace('/pages/client/history-order/index', { orderNo: no }); return false }
    orderInfo.value = res; updateDuration()
    if (res.status === '待支付') { stopTimers(); replace('/pages/boss/payment/index', { orderNo: no }) }
    else if (res.status === '待接单' && res.replacement?.active) { stopTimers(); replace('/pages/boss/waiting/index', { orderNo: no }) }
    else if (res.status === '已完成') { stopTimers(); replace('/pages/boss/payment/index', { orderNo: no }) }
    else if (res.status === '已取消') { stopTimers(); toast('订单已取消'); goMain('home') }
    return true
  } catch (error) { if (current()) toast(getErrorMessage(error, '订单刷新失败')); return false }
}
async function handleManualRefresh() { if (refreshing.value) return; refreshing.value = true; try { if (await checkOrder()) success('刷新成功') } finally { refreshing.value = false } }
async function handleRenewal() { const token = getStorage<string>('token'); if (!canUseOnlineActions() || !orderInfo.value?.can_renew || renewing.value || replacementActive.value) return; if (!(await confirm(`确认续单${renewalUnits.value}份？\n增加${formatHours(baseHours.value * renewalUnits.value)}，需支付💎${diamond(renewalDiamonds.value)}`, '确认续单'))) return; if (!canUseOnlineActions() || getStorage<string>('token') !== token) return; renewing.value = true; try { const result = await createRenewal(orderNo.value, renewalUnits.value); stopTimers(); success(result.created ? '续单已创建' : '已有待支付续单'); replace('/pages/boss/payment/index', { orderNo: result.order_no }) } catch (error) { toast(getErrorMessage(error, '续单创建失败')) } finally { renewing.value = false } }
function continueRenewalPayment() { if (!canUseOnlineActions()) return; const no = orderInfo.value?.pending_renewal_order_no; if (!no) return; stopTimers(); replace('/pages/boss/payment/index', { orderNo: no }) }
function copyRoom() { const room = orderInfo.value?.kook_room_number; if (room) uni.setClipboardData({ data: room, success: () => success('KOOK房间号已复制') }) }
function canUseOnlineActions() { return Boolean(pageVisible && !staffRedirected.value && orderInfo.value && getStorage<string>('token')) }
function goPayment() { if (!canUseOnlineActions()) return; replace('/pages/boss/payment/index', { orderNo: orderNo.value }) }
function stopTimers() { if (orderTimer) clearInterval(orderTimer); if (durationTimer) clearInterval(durationTimer); orderTimer = null; durationTimer = null }
onLoad(query => { orderNo.value = String(query?.orderNo || '') })
function invalidateOrderView() { readGeneration++; orderInfo.value = null; stopTimers() }
function sessionChanged() { pageVisible = false; invalidateOrderView() }
function startPolling() { if (!pageVisible || staffRedirected.value) return; stopTimers(); void checkOrder(); orderTimer = setInterval(checkOrder, 5000); durationTimer = setInterval(updateDuration, 1000) }
uni.$on(SESSION_CHANGED_EVENT, sessionChanged); uni.$on(SESSION_EXPIRED_EVENT, sessionChanged)
onMounted(() => { mounted = true; startPolling() })
onShow(() => { if (!pageVisible) { pageVisible = true; if (mounted) startPolling() } })
onHide(() => { pageVisible = false; invalidateOrderView() })
function dispose() { pageVisible = false; invalidateOrderView(); uni.$off(SESSION_CHANGED_EVENT, sessionChanged); uni.$off(SESSION_EXPIRED_EVENT, sessionChanged) }
onUnload(dispose); onUnmounted(dispose)
const goMain = (tab = 'home') => relaunch('/pages/boss/home/index', { tab })
</script>

<style lang="scss" scoped>
.progress-page { min-height:100vh;padding:20rpx 24rpx 220rpx;box-sizing:border-box;color:var(--ui-text, #172116);background:radial-gradient(ellipse at 12% 0%,rgba(216,161,68,.10),transparent 36%),radial-gradient(ellipse at 88% 14%,var(--ui-accent-soft, rgba(47,155,99,.10)),transparent 32%),linear-gradient(180deg,var(--ui-soft, #fbf7ef),var(--ui-soft, #f7f3ea) 48%,var(--ui-surface, #fffaf2)); }
.status-bar { display:flex;align-items:center;gap:14rpx;padding:18rpx 22rpx;border-radius:22rpx;border:1rpx solid var(--ui-accent-line, rgba(47,155,99,.18));background:var(--ui-surface, rgba(246,252,247,.95)); }.status-bar--replacement { border-color:var(--ui-danger, rgba(200,61,61,.2));background:var(--ui-surface, #fff5f5); }.live-dot { width:16rpx;height:16rpx;border-radius:50%;background:var(--ui-danger-fill, #ef5b5b);box-shadow:0 0 0 8rpx var(--ui-shadow, rgba(239,91,91,.12)); }.live-dot.waiting { background:#d8a144;box-shadow:0 0 0 8rpx var(--ui-shadow, rgba(216,161,68,.12)); }.live-dot.danger { background:var(--ui-danger-fill, #c83d3d);box-shadow:0 0 0 8rpx var(--ui-shadow, rgba(200,61,61,.12)); }.status-copy { flex:1; }.status-copy text,.hero-title { display:block; }.status-copy text:first-child { font-size:25rpx;font-weight:900; }.status-copy text:last-child { margin-top:4rpx;color:var(--ui-muted, #7d877a);font-size:20rpx; }.live-tag { padding:7rpx 14rpx;border-radius:999rpx;color:var(--ui-danger, #c43232);font-size:20rpx;font-weight:900;background:var(--ui-danger-fill, rgba(239,91,91,.10)); }
.hero-card,.card { margin-top:22rpx;border-radius:28rpx;background:var(--ui-surface, rgba(255,255,255,.96));border:1rpx solid var(--ui-accent-line, rgba(39,61,42,.08));box-shadow:0 14rpx 36rpx var(--ui-shadow, rgba(39,61,42,.06)); }.hero-card { padding:32rpx 28rpx;background:linear-gradient(135deg,var(--ui-soft, #f1f7f1),var(--ui-surface, #fffaf0)); }.hero-title { font-size:40rpx;font-weight:900; }.timer-card { margin-top:24rpx;padding:26rpx;border-radius:24rpx;text-align:center;color:#fff;background:var(--ui-gradient); }.timer-card--replacement { background:linear-gradient(135deg,var(--ui-danger-fill, #d46b6b),var(--ui-danger-fill, #9f2e2e)); }.timer-card text { display:block; }.timer-card text:first-child,.timer-card text:last-child { color:rgba(255,255,255,.78);font-size:21rpx; }.timer-card text:nth-child(2) { margin-top:6rpx;font-family:monospace;font-size:52rpx;font-weight:900; }.hero-meta { display:grid;grid-template-columns:1fr 1fr;gap:14rpx;margin-top:18rpx; }.hero-meta view { padding:16rpx;border-radius:18rpx;background:var(--ui-surface, rgba(255,255,255,.72)); }.hero-meta text { display:block; }.hero-meta text:first-child { color:var(--ui-muted, #879083);font-size:20rpx; }.hero-meta text:last-child { margin-top:5rpx;font-size:23rpx;font-weight:900;word-break:break-all; }
.amount-card { margin-top:22rpx;padding:28rpx;display:flex;align-items:center;justify-content:space-between;border-radius:28rpx;color:#fff;background:var(--ui-gradient); }.amount-card view:first-child text { display:block; }.amount-card view:first-child text:first-child,.amount-card view:first-child text:last-child { color:rgba(255,255,255,.72);font-size:21rpx; }.amount-card view:first-child text:nth-child(2) { margin-top:5rpx;font-size:54rpx;font-weight:900; }.amount-currency { display:inline!important;margin-right:4rpx;font-size:28rpx!important; }.shield { width:70rpx;height:70rpx;display:flex;align-items:center;justify-content:center;border-radius:50%;background:rgba(255,255,255,.15);font-weight:900; }
.card { padding:26rpx; }.card-head { display:flex;align-items:flex-start;justify-content:space-between;gap:20rpx;margin-bottom:20rpx; }.card-head>view { flex:1;min-width:0; }.card-title,.card-sub { display:block; }.card-title { font-size:30rpx;font-weight:900; }.standalone-title { margin-bottom:20rpx; }.card-sub { margin-top:6rpx;color:var(--ui-muted, #879083);font-size:21rpx;line-height:1.45; }.order-status,.renewal-count { padding:7rpx 14rpx;border-radius:999rpx;color:var(--ui-accent, #1f7c4b);font-size:21rpx;font-weight:900;background:var(--ui-soft, #eef8f1); }.mini-btn { min-width:104rpx;height:58rpx;margin:0;padding:0 18rpx;border-radius:999rpx;color:var(--ui-accent, #1f7c4b);font-size:22rpx;font-weight:900;background:var(--ui-soft, #eef8f1); }.mini-btn::after,.renewal-btn::after,.continue-pay-btn::after,.footer-actions button::after { border:none; }
.renewal-card { border-color:var(--ui-gold-line, rgba(216,161,68,.18));background:linear-gradient(180deg,var(--ui-surface, #fffdf8),var(--ui-surface, #fff)); }.renewal-summary,.unit-options { display:grid;grid-template-columns:repeat(3,1fr);gap:12rpx; }.renewal-summary view,.unit-option { padding:18rpx 8rpx;border-radius:18rpx;text-align:center;background:var(--ui-soft, #f7faf4); }.renewal-summary view { background:transparent;border-radius:0; }.renewal-summary text,.unit-option text { display:block; }.renewal-summary text:first-child,.unit-option text:last-child { color:var(--ui-muted, #879083);font-size:20rpx; }.renewal-summary text:last-child,.unit-option text:first-child { margin-top:5rpx;font-weight:900; }.renewal-label { display:block;margin-top:22rpx;color:var(--ui-muted, #687665);font-size:23rpx;font-weight:800; }.unit-options { margin-top:12rpx; }.unit-option.active { color:var(--ui-accent, #1f7c4b);border:1rpx solid var(--ui-accent-line, rgba(47,155,99,.28));background:var(--ui-soft, #eef8f1); }.renewal-price-row { display:grid;grid-template-columns:1fr 1fr;gap:12rpx;margin-top:16rpx; }.renewal-price-row view { display:flex;justify-content:space-between;padding:16rpx;border-radius:16rpx;background:var(--ui-surface, #fff8e8);font-size:22rpx; }.renewal-btn { width:100%;margin-top:16rpx;border-radius:999rpx;color:#fff;background:var(--ui-primary, #1f7c4b); }.renewal-tip { display:block;margin-top:10rpx;color:var(--ui-muted, #879083);font-size:20rpx;text-align:center; }.pending-renewal { margin-top:16rpx;padding:18rpx;border-radius:18rpx;background:var(--ui-surface, #fff5df); }.continue-pay-btn { margin-top:10rpx;border-radius:999rpx;color:#fff;background:#a87520; }.renewal-history { margin-top:18rpx; }.renewal-history-title { font-weight:900; }.renewal-history-row { display:flex;justify-content:space-between;margin-top:10rpx;font-size:21rpx; }
.player-track { white-space:nowrap; }.player-card { width:250rpx;display:inline-flex;align-items:center;gap:12rpx;margin-right:12rpx;padding:16rpx;border-radius:20rpx;background:var(--ui-soft, #f7faf4);vertical-align:top;box-sizing:border-box; }.player-card--missing { border:1rpx dashed var(--ui-danger, rgba(200,61,61,.25));background:var(--ui-surface, #fff7f7); }.player-avatar { width:70rpx;height:70rpx;flex-shrink:0;border-radius:50%; }.player-avatar--empty { display:flex;align-items:center;justify-content:center;color:#fff;font-weight:900;background:var(--ui-primary, #2f9b63); }.player-main { min-width:0; }.player-main text { display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis; }.player-main text:first-child { font-weight:900; }.player-main text:nth-child(2) { margin-top:4rpx;color:var(--ui-muted, #879083);font-size:20rpx; }.entry-text { margin-top:5rpx;color:var(--ui-gold, #a87520);font-size:18rpx; }.entry-confirmed,.entry-waived { color:var(--ui-accent, #1f7c4b); }.entry-overdue,.entry-late_confirmed { color:var(--ui-danger, #b33434); }.entry-alert { margin-top:18rpx;padding:16rpx;border-radius:16rpx;color:var(--ui-danger, #8f4d35);background:var(--ui-surface, #fff2ec); }.entry-alert text { display:block; }.entry-alert text:first-child { font-weight:900; }.entry-alert text:last-child { margin-top:5rpx;font-size:20rpx; }
.info-row { min-height:68rpx;display:flex;align-items:center;justify-content:space-between;gap:20rpx;border-bottom:1rpx solid var(--ui-accent-line, rgba(39,61,42,.07));font-size:24rpx; }.info-row text:first-child { color:var(--ui-muted, #7d877a); }.info-row text:last-child { flex:1;text-align:right;font-weight:800; }.kook-row text:last-child { color:var(--ui-accent, #1f7c4b); }.flow-list { display:flex;flex-direction:column;gap:14rpx; }.flow-item { display:flex;align-items:center;gap:14rpx;color:var(--ui-muted, #9aa097); }.flow-item>text { width:48rpx;height:48rpx;display:flex;align-items:center;justify-content:center;border-radius:50%;background:var(--ui-soft, #eef1ec);font-weight:900; }.flow-item view text { display:block; }.flow-item view text:first-child { font-weight:900; }.flow-item view text:last-child { margin-top:4rpx;font-size:20rpx; }.flow-item.active,.flow-item.done { color:var(--ui-accent, #1f7c4b); }.flow-item.active>text,.flow-item.done>text { color:#fff;background:var(--ui-primary, #1f7c4b); }
.footer-actions { position:fixed;left:24rpx;right:24rpx;bottom:calc(24rpx + env(safe-area-inset-bottom));display:grid;grid-template-columns:repeat(2,1fr);gap:12rpx;z-index:20; }.footer-actions button { min-height:72rpx;border-radius:999rpx;font-size:24rpx;font-weight:900; }.ghost-btn { color:var(--ui-muted, #687665);background:var(--ui-surface, #fff); }.primary-btn { color:#fff;background:var(--ui-primary, #1f7c4b); }.wide { grid-column:1 / -1; }
</style>

<style scoped>
.diamond-value.diamond-value { display: inline-flex; align-items: center; gap: 4rpx; vertical-align: middle; padding: 0; border-radius: 0; background: transparent; }
.diamond-value.diamond-value > text { display: inline; color: inherit; font-size: inherit; font-weight: inherit; margin: 0; }
.diamond-unit, .diamond-value .diamond-unit { display: inline-block; width: 26rpx; height: 26rpx; flex-shrink: 0; vertical-align: middle; border-radius: 0; }
.amount-card .paid-amount { display: flex; align-items: center; gap: 8rpx; margin-top: 5rpx; }
.amount-card > view:first-child .paid-amount text:first-child, .amount-card > view:first-child .paid-amount text:last-child { font-size: 54rpx; color: #fff; font-weight: 900; margin: 0; }
.amount-card .paid-amount .diamond-unit { width: 32rpx; height: 32rpx; }
.shield-diamond { width: 50rpx; height: 50rpx; }
.info-row > .diamond-value { flex: 1; justify-content: flex-end; text-align: right; font-weight: 800; }
</style>
