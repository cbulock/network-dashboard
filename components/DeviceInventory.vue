<script setup>
import { formatTimestamp } from '~/utils/format-date.js';
import { getUnreservedDeviceIps } from '~/utils/network-match.js';
import { devicePresentation, healthPresentation, hostIp, inventoryIssues } from '~/utils/device-presentation.js';
import { DEVICE_TYPES, DEVICE_ROLES } from '~/utils/inventory-model.js';
import { defaultInventoryFilters, restoreInventoryFilters, inventoryFiltersFromQuery, filterInventory, sortInventory } from '~/utils/inventory-view.js';
const route = useRoute();
const props = defineProps({ cleanup: { type: Boolean, default: false } });
const isCleanup = props.cleanup;
const pageTitle = isCleanup ? 'Device cleanup' : 'Device inventory';
useHead({ title: pageTitle });
const stateKey = isCleanup ? 'cleanup' : 'inventory';
const storageKey = `network-dashboard:${stateKey}-filters:v2`;
const state = useState(`inventory-view:${stateKey}`, () => ({ filters: defaultInventoryFilters(isCleanup), page: 1, pageSize: 25, expanded: [], scroll: 0, initialized: false }));
const filters = computed(() => state.value.filters);
const page = computed({ get: () => state.value.page, set: value => { state.value.page = value; } });
const showFilters = ref(false), refreshing = ref(false), lastRefreshed = ref('');
let restoring = false;
// Start both requests together and render the destination before client data arrives.
const { data: devicesData, pending, error, refresh: refreshDevices } = useFetch('/api/inventory/devices', { lazy: true, default: () => ({ devices: [] }) });
const { data: lookups, pending: lookupsPending, error: lookupsError, refresh: refreshLookups } = useFetch('/api/inventory/lookups', { lazy: true, default: () => ({ tags: [], vlans: [], reservedRanges: [] }) });
const viewError = computed(() => error.value || (isCleanup && lookupsError.value));
const viewPending = computed(() => pending.value || (isCleanup && lookupsPending.value));
const ranges = computed(() => lookups.value?.reservedRanges || lookups.value?.virtualSubnets || []);
const devices = computed(() => {
  const all = devicesData.value?.devices || [];
  if (!isCleanup) return all;
  if (lookupsError.value || lookupsPending.value) return [];
  return all.map(device => ({ ...device, cleanupIps: getUnreservedDeviceIps(device, ranges.value) })).filter(device => device.cleanupIps.length);
});
const deviceIcons = {
  Switch: 'switch', 'Access point': 'wifi', Router: 'network', Server: 'server',
  Printer: 'printer', Phone: 'phone', Tablet: 'phone', Computer: 'screen', 'TV / media player': 'screen',
};
const matches = computed(() => filterInventory(devices.value, filters.value));
const issues = computed(() => {
  const result = new Map();
  for (const device of matches.value) {
    const reasons = inventoryIssues(device);
    if (reasons.length) result.set(device.id, reasons);
  }
  return result;
});
const visibleDevices = computed(() => {
  const rows = state.value.issuesOnly && issues.value.size
    ? matches.value.filter(device => issues.value.has(device.id))
    : matches.value;
  return sortInventory(rows, filters.value);
});
function toggleIssues() {
  if (!state.value.issuesOnly) state.value.previousPage = page.value;
  state.value.issuesOnly = !state.value.issuesOnly;
  page.value = state.value.issuesOnly ? 1 : Math.min(state.value.previousPage || 1, totalPages.value);
}
watch([issues, viewPending], ([current, loading]) => {
  if (!loading && !viewError.value && !current.size) state.value.issuesOnly = false;
}, { immediate: true });
const totalPages = computed(() => Math.max(1, Math.ceil(visibleDevices.value.length / state.value.pageSize)));
const pagedDevices = computed(() => visibleDevices.value.slice((page.value - 1) * state.value.pageSize, page.value * state.value.pageSize));
const results = ref(null);
function columnSort(key) {
  if (filters.value.sortBy !== key) return undefined;
  return filters.value.sortDir === 'asc' ? 'ascending' : 'descending';
}
async function goToPage(number) {
  page.value = number;
  await nextTick();
  results.value?.scrollIntoView({ block: 'start' });
  results.value?.querySelector('.expand-button')?.focus({ preventScroll: true });
}
const networkOptions = computed(() => {
  const known = new Map((lookups.value?.vlans || []).map(network => [String(network.id), { value: String(network.id), label: network.name, color: network.color }]));
  for (const device of devices.value) for (const network of device.vlans || [])
    if (!known.has(String(network.id))) known.set(String(network.id), { value: String(network.id), label: network.name, color: network.color });
  for (const id of filters.value.networks) if (id !== 'none' && !known.has(id)) known.set(id, { value: id, label: `Unavailable network (${id})` });
  return [...known.values(), { value: 'none', label: 'No matching network' }];
});
const typeOptions = DEVICE_TYPES.map(value => ({ value, label: value }));
const roleOptions = DEVICE_ROLES.map(value => ({ value, label: value }));
const healthOptions = ['Healthy', 'Failing', 'Not monitored', 'Unknown'].map(value => ({ value, label: value }));
const tagOptions = computed(() => [...new Set([...(lookups.value?.tags || []).map(tag => tag.name), ...filters.value.tags])].sort().map(value => ({ value, label: value })));
const rangeOptions = computed(() => {
  const known = new Map(ranges.value.map(range => [String(range.id), { value: String(range.id), label: range.name }]));
  for (const id of filters.value.ranges || []) if (!known.has(id)) known.set(id, { value: id, label: `Unavailable range (${id})` });
  return [...known.values()];
});
const activeFilters = computed(() => {
  const chips = [];
  for (const key of ['networks', 'ranges', 'types', 'roles', 'health', 'tags']) for (const value of filters.value[key] || [])
    chips.push({ key, value, color: key === 'networks' ? networkOptions.value.find(option => option.value === value)?.color : null, label: key === 'networks' ? networkOptions.value.find(option => option.value === value)?.label || value : key === 'ranges' ? `Range: ${rangeOptions.value.find(option => option.value === value)?.label || value}` : value });
  if (filters.value.withIpOnly) chips.push({ key: 'withIpOnly', label: 'Has IP address' });
  if (filters.value.dnsMismatch) chips.push({ key: 'dnsMismatch', label: 'DNS mismatch' });
  return chips;
});
function removeFilter(chip) {
  if (Array.isArray(filters.value[chip.key])) filters.value[chip.key] = filters.value[chip.key].filter(value => value !== chip.value);
  else filters.value[chip.key] = false;
}
function clearFilters() { state.value.issuesOnly = false; state.value.filters = { ...defaultInventoryFilters(isCleanup), scope: filters.value.scope }; }
function toggleRow(id) { state.value.expanded = state.value.expanded.includes(id) ? state.value.expanded.filter(value => value !== id) : [...state.value.expanded, id]; }
function rowClick(event, id) { if (!event.target.closest('a,button,input,select,summary') && !window.getSelection()?.toString()) toggleRow(id); }
const subtitle = device => device.hostname && device.hostname.trim().toLowerCase() !== device.name?.trim().toLowerCase() ? device.hostname : '';
const preview = device => devicePresentation(device, lookups.value);
const detailLink = device => ({ path: `/devices/${device.id}`, query: isCleanup ? { from: 'cleanup' } : {} });

const connectionLabel = device => [device.connection?.kind, device.connection?.wifi].filter(Boolean).join(' · ');
function relativeTime(value) {
  if (!value || !Number.isFinite(Date.parse(value))) return 'Unknown';
  const days = Math.floor((Date.now() - Date.parse(value)) / 86400000);
  if (days > 0) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(value)) / 60000));
  if (minutes >= 60) { const hours = Math.floor(minutes / 60); return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`; }
  return minutes ? `${minutes} min ago` : 'Just now';
}
async function refreshAll() {
  refreshing.value = true;
  try { await Promise.all([refreshDevices(), refreshLookups()]); if (!error.value && !lookupsError.value) lastRefreshed.value = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
  finally { refreshing.value = false; }
}
function persist() {
  if (restoring || !state.value.initialized || !import.meta.client) return;
  try { localStorage.setItem(storageKey, JSON.stringify({ ...filters.value, pageSize: state.value.pageSize })); } catch { /* Storage is optional. */ }
}
watch(filters, () => { if (!restoring) { page.value = 1; state.value.previousPage = 1; state.value.expanded = []; } persist(); }, { deep: true, flush: 'sync' });
watch(() => state.value.pageSize, () => { page.value = 1; state.value.previousPage = 1; persist(); });
watch([totalPages, viewPending], () => { if (!viewPending.value) page.value = Math.min(page.value, totalPages.value); });
function applyRouteFilters() {
  if (isCleanup) return;
  const queryFilters = inventoryFiltersFromQuery(route.query);
  const queryKey = JSON.stringify(queryFilters);
  if (queryFilters && state.value.networkQuery !== queryKey) {
    state.value.issuesOnly = false;
    state.value.filters = queryFilters;
    state.value.scroll = 0;
  }
  state.value.networkQuery = queryKey;
}
watch(() => route.query, () => { if (state.value.initialized) applyRouteFilters(); });
onMounted(async () => {
  if (!state.value.initialized) {
    restoring = true;
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) || localStorage.getItem(`network-dashboard:${stateKey}-filters:v1`) || 'null');
      state.value.filters = restoreInventoryFilters(saved, isCleanup);
      if ([25, 50, 100].includes(saved?.pageSize)) state.value.pageSize = saved.pageSize;
    } catch { /* Invalid saved settings do not block the inventory. */ }
    state.value.initialized = true;
    restoring = false;
  }
  applyRouteFilters();
  if (!viewPending.value) page.value = Math.min(page.value, totalPages.value);
  const restoreScroll = async () => {
    await nextTick();
    window.requestAnimationFrame(() => window.scrollTo({ top: state.value.scroll, behavior: 'instant' }));
  };
  if (viewPending.value) {
    const stop = watch(viewPending, loading => {
      if (!loading) { stop(); restoreScroll(); }
    });
  } else {
    restoreScroll();
  }
});
onBeforeRouteLeave(to => {
  state.value.scroll = window.scrollY;
  if (!to.path.startsWith('/devices/')) state.value.networkQuery = null;
});
</script>

<template>
  <div class="inventory-page">
    <header class="page-heading">
      <div>
        <div class="title-line">
          <h1>{{ pageTitle }}</h1>
          <div v-if="!viewPending && !viewError" class="result-count" role="status">{{ visibleDevices.length }}<span class="sr-only"> devices</span></div>
        </div>
        <p v-if="isCleanup" class="muted">Devices with IP addresses outside your reserved ranges.</p>
      </div>
      <div class="heading-actions">
        <button class="ui-button" :disabled="refreshing || viewPending" @click="refreshAll"><AppIcon name="refresh" :size="16" />{{ refreshing ? 'Refreshing…' : 'Refresh' }}</button>
        <NuxtLink v-if="isCleanup" class="ui-button" to="/network">Manage ranges</NuxtLink>
        <NuxtLink v-else class="ui-button primary" to="/devices/new"><AppIcon name="plus" :size="16" />New device</NuxtLink>
      </div>
    </header>
    <section class="inventory-panel" aria-label="Devices" :aria-busy="viewPending">
      <div class="inventory-toolbar">
        <div class="scope-controls" role="group" aria-label="Inventory scope"><button v-for="scope in [{ id: 'current', label: 'Current' }, { id: 'history', label: 'History' }, { id: 'all', label: 'All records' }]" :key="scope.id" :aria-pressed="filters.scope === scope.id" @click="filters.scope = scope.id">{{ scope.label }}</button></div>
        <label class="search-field"><AppIcon name="search" :size="17" /><span class="sr-only">Search devices by name, IP or MAC</span><input v-model="filters.search" type="search" placeholder="Search name, IP, MAC…"></label>
        <button v-if="issues.size && !viewError" class="ui-button issue-button"
          :aria-pressed="!!state.issuesOnly" @click="toggleIssues">
          <AppIcon name="warning" :size="15" />
          {{ issues.size }} {{ issues.size === 1 ? 'issue' : 'issues' }}
          <AppIcon v-if="state.issuesOnly" name="close" :size="14" />
        </button>
        <button class="ui-button" :aria-expanded="showFilters" aria-controls="inventory-filters" @click="showFilters = !showFilters">
          <AppIcon name="filters" :size="16" />Filters
        </button>
        <div class="sort-controls"><label><span class="sr-only">Sort by</span><select v-model="filters.sortBy"><option value="name">Name</option><option value="type">Device type</option><option value="health">Health</option><option value="network">Network</option><option value="lastSeen">Last seen</option></select></label><button class="text-button" :aria-label="`Sort ${filters.sortDir === 'asc' ? 'descending' : 'ascending'}`" @click="filters.sortDir = filters.sortDir === 'asc' ? 'desc' : 'asc'">{{ filters.sortDir === 'asc' ? '↑' : '↓' }}</button></div>
      </div>
      <div v-show="showFilters" id="inventory-filters" class="primary-filters surface">
        <InventoryFilter v-model="filters.networks" label="Networks" :options="networkOptions" />
        <InventoryFilter v-model="filters.types" label="Device types" :options="typeOptions" />
        <InventoryFilter v-model="filters.roles" label="Roles" :options="roleOptions" />
        <InventoryFilter v-model="filters.health" label="Monitoring health" all-label="All health states" :options="healthOptions" />
        <InventoryFilter v-model="filters.ranges" label="Reserved ranges" :options="rangeOptions" />
        <InventoryFilter v-model="filters.tags" label="Tags" :options="tagOptions" />
        <label class="check"><input v-model="filters.withIpOnly" type="checkbox">Has an IP address</label>
        <label class="check"><input v-model="filters.dnsMismatch" type="checkbox">DNS mismatch</label>
      </div>
      <div v-if="activeFilters.length" class="active-filters"><button v-for="chip in activeFilters" :key="`${chip.key}:${chip.value}`" class="filter-chip" :aria-label="`Remove ${chip.label} filter`" @click="removeFilter(chip)"><VlanColorIndicator :color="chip.color" />{{ chip.label }}<AppIcon name="close" :size="12" /></button><button class="text-button" @click="clearFilters">Clear filters</button></div>
      <p v-if="filters.scope === 'history'" class="scope-note">Not seen for over 90 days. Configured and monitored devices remain in Current.</p>
      <p v-if="lookupsError && !isCleanup" class="lookup-warning" role="status">Network and tag options may be incomplete. <button class="text-button" @click="refreshAll">Retry</button></p>

      <div v-if="viewError" class="empty-state" role="alert"><h2>{{ isCleanup && lookupsError ? 'Reserved ranges are unavailable' : 'Inventory is unavailable' }}</h2><p>Check the connection and try again.</p><button class="ui-button" @click="refreshAll">Try again</button></div>
      <div v-else-if="viewPending" class="empty-state">Loading device inventory…</div>
      <div v-else-if="!visibleDevices.length" class="empty-state"><h2>{{ activeFilters.length || filters.search ? 'No matching devices' : filters.scope === 'history' ? 'No historical devices' : isCleanup ? 'No devices need cleanup' : 'No devices in this view' }}</h2><button v-if="activeFilters.length || filters.search" class="ui-button" @click="clearFilters">Clear filters</button><button v-else-if="filters.scope !== 'all'" class="ui-button" @click="filters.scope = 'all'">View all records</button></div>
      <table v-else ref="results" class="device-list surface">
        <caption class="sr-only">{{ pageTitle }}, page {{ page }} of {{ totalPages }}</caption>
        <thead>
          <tr class="column-headings">
            <th scope="col" :aria-sort="columnSort('name')">Device</th>
            <th scope="col" class="type-heading" :aria-sort="columnSort('type')">Type</th>
            <th scope="col" :aria-sort="columnSort('network')">{{ isCleanup ? 'Outside reserved ranges' : 'Address / network' }}</th>
            <th scope="col" :aria-sort="columnSort('health')">Health</th>
            <th scope="col"><span class="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody v-for="device in pagedDevices" :key="device.id" class="device-entry">
          <tr class="device-row" :class="{ expanded: state.expanded.includes(device.id) }" @click="rowClick($event, device.id)">
            <th scope="row" class="identity">
              <button class="expand-button" :aria-label="`${state.expanded.includes(device.id) ? 'Collapse' : 'Expand'} ${device.name}`"
                :aria-expanded="state.expanded.includes(device.id)"
                :aria-controls="state.expanded.includes(device.id) ? `device-preview-${device.id}` : undefined"
                @click="toggleRow(device.id)">
                <AppIcon class="type-icon" :name="deviceIcons[device.deviceType] || 'device'" :size="18" />
                <AppIcon class="disclosure" name="chevron" :size="17" />
              </button>
              <div>
                <span class="device-name">{{ device.name }}</span>
                <span v-if="subtitle(device)" class="secondary hostname">{{ subtitle(device) }}</span>
                <span class="mobile-type secondary" aria-hidden="true">{{ device.deviceType || 'Unknown' }}</span>
              </div>
            </th>
            <td class="device-type">{{ device.deviceType || 'Unknown' }}</td>
            <td class="address-cell"><template v-if="isCleanup"><span v-for="ip in device.cleanupIps" :key="ip" class="mono address-line">{{ hostIp(ip) }}</span></template><template v-else><span class="mono">{{ hostIp(device.primaryIp) || 'No address' }}</span><span v-if="device.allIps?.length > 1" class="extra-ips">+{{ device.allIps.length - 1 }}</span></template><span v-if="device.vlans?.length" class="secondary"><template v-for="(network, index) in device.vlans" :key="network.id"><template v-if="index">, </template><VlanColorIndicator :color="network.color" />{{ network.name }}</template></span><span v-if="device.dnsComparison?.state === 'pending'" class="secondary">DNS updating</span></td>
            <td class="health-cell"><span class="health" :class="healthPresentation(device).tone"><span aria-hidden="true">●</span>{{ healthPresentation(device).label }}</span><template v-for="reason in issues.get(device.id)" :key="reason">
                <span v-if="reason !== 'Failing'" class="device-warning">{{ reason }}</span>
              </template></td>
            <td class="device-actions">
              <NuxtLink :to="detailLink(device)" class="ui-button quiet details-button" :aria-label="`Open details for ${device.name}`">Details</NuxtLink>
            </td>
          </tr>
          <tr v-if="state.expanded.includes(device.id)" :id="`device-preview-${device.id}`" class="preview-row">
            <td colspan="5" class="device-preview">
              <p v-if="device.dnsComparison?.hasMismatch" class="notice">DNS points to {{ [...new Set((device.dnsComparison.records || []).map(record => record.ip))].join(', ') || 'a different address' }}. <NuxtLink :to="detailLink(device)">Review address settings</NuxtLink></p>
              <p v-if="preview(device).operation && preview(device).operation.tone !== 'success'" class="notice">{{ preview(device).operation.label }}</p>
              <dl class="preview-grid">
                <div><dt>Addresses</dt><dd v-if="preview(device).addresses.length"><div v-for="address in preview(device).addresses" :key="address.ip" class="preview-address"><CopyValue class="mono" :value="address.ip" label="IP address" /><span v-if="address.network || address.range" class="secondary"><template v-if="address.network"><VlanColorIndicator :color="address.network.color" />{{ address.network.name }}</template><template v-if="address.network && address.range"> · </template>{{ address.range?.name }}</span></div></dd><dd v-else class="muted">No reported address</dd></div>
                <div v-if="device.mac"><dt>MAC address</dt><dd><CopyValue class="mono" :value="device.mac" label="MAC address" /></dd></div>
                <div v-if="device.hardware?.model"><dt>Hardware</dt><dd>{{ device.hardware.model }}<span v-if="device.hardware.firmware" class="secondary">Firmware {{ device.hardware.firmware }}</span></dd></div>
                <div v-if="connectionLabel(device)"><dt>Connection</dt><dd>{{ connectionLabel(device) }}<span v-if="device.connection.accessPointMac" class="secondary">Access point {{ device.connection.accessPointMac }}</span></dd></div>
                <div><dt>Last seen</dt><dd><time :datetime="device.lastSeen || undefined" :title="formatTimestamp(device.lastSeen)">{{ relativeTime(device.lastSeen) }}</time><span class="secondary">{{ formatTimestamp(device.lastSeen) }}</span></dd></div>
                <div v-if="device.monitoring?.count"><dt>Monitoring</dt><dd>{{ device.monitoring.count }} {{ device.monitoring.count === 1 ? 'check' : 'checks' }}<span class="secondary">{{ device.monitoring.stale ? 'Result is over 24 hours old · ' : 'Last checked ' }}{{ formatTimestamp(device.monitoring.checkedAt) }}</span></dd></div>
                <div><dt>DNS</dt><dd>{{ preview(device).dnsLabel }}</dd></div>
              </dl>
              <div class="preview-organization"><span>Role: {{ device.role || 'Unassigned' }}</span><span v-for="tag in device.tags" :key="tag.id || tag.name" class="tag-label">{{ tag.name }}</span><p v-if="device.notes" class="notes">{{ device.notes }}</p></div>
              <div class="preview-footer"><span class="muted">{{ device.lifecycle?.reason }}</span><NuxtLink :to="detailLink(device)" class="text-button">Full device details <AppIcon name="arrow" :size="14" /></NuxtLink></div>
            </td>
          </tr>
        </tbody>
      </table>
      <footer v-if="!viewPending && !viewError && visibleDevices.length" class="table-footer">
        <span v-if="lastRefreshed" class="muted">Refreshed {{ lastRefreshed }}</span>
        <span v-if="totalPages > 1">{{ (page - 1) * state.pageSize + 1 }}–{{ Math.min(page * state.pageSize, visibleDevices.length) }} of {{ visibleDevices.length }}</span>
        <div class="pagination">
          <label>Per page
            <select v-model.number="state.pageSize" @change="goToPage(1)">
              <option v-for="size in [25, 50, 100]" :key="size" :value="size">{{ size }}</option>
            </select>
          </label>
          <button class="ui-button" :disabled="page <= 1" aria-label="Previous page" @click="goToPage(page - 1)">Previous</button>
          <span role="status"><span class="sr-only">Page </span>{{ page }} / {{ totalPages }}</span>
          <button class="ui-button" :disabled="page >= totalPages" aria-label="Next page" @click="goToPage(page + 1)">Next</button>
        </div>
      </footer>
    </section>
    <div class="inventory-utility">
      <NuxtLink :to="isCleanup ? '/' : '/cleanup'">{{ isCleanup ? 'Back to device inventory' : 'Device cleanup' }}</NuxtLink>
    </div>
  </div>
</template>

<style scoped>
.inventory-page { display: grid; grid-template-columns: minmax(0,1fr); gap: 18px; }
.title-line, .inventory-toolbar, .scope-controls, .search-field, .sort-controls, .active-filters,
.filter-chip, .pagination, .table-footer, .preview-footer, .identity, .check {
  display: flex;
  align-items: center;
  gap: 8px;
}
.inventory-toolbar, .title-line, .active-filters, .table-footer, .preview-footer { flex-wrap: wrap; }
.title-line { gap: 12px; }
.result-count { color: var(--fg-muted); font-size: 12px; background: var(--border-muted); border-radius: 6px; padding: 3px 7px; }
.page-heading p { margin: 6px 0 0; }
.inventory-toolbar, .primary-filters, .active-filters { margin-bottom: 14px; }
.scope-controls { padding: 3px; border-radius: 9px; gap: 2px; background: var(--border-muted); }
.scope-controls button {
  border: 0;
  border-radius: 7px;
  padding: 8px 11px;
  background: transparent;
  color: var(--fg-muted);
  font-size: 13px;
}
.scope-controls button[aria-pressed=true] {
  background: var(--surface-raised);
  color: var(--fg);
  box-shadow: 0 1px 3px #14213217;
  font-weight: 600;
}
.search-field, select, .sort-controls {
  border: 1px solid var(--border);
  min-height: 38px;
  border-radius: 8px;
  background: var(--surface-raised);
  color: var(--fg-muted);
}
.search-field { flex: 1 1 190px; padding: 0 11px; flex-wrap: nowrap; min-width: 0; }
.search-field input { border: 0; background: transparent; color: var(--fg); flex: 1; min-width: 0; font-size: 14px; padding: 8px 0; }
.search-field input::placeholder { color: var(--fg-muted); }
.inventory-toolbar .ui-button { padding: 8px 11px; font-size: 13px; }
.inventory-toolbar [aria-expanded=true] { background: var(--accent-muted); color: var(--accent); }
.issue-button { color: var(--danger); background: color-mix(in srgb,var(--danger) 6%,var(--surface-raised)); border-color: color-mix(in srgb,var(--danger) 24%,var(--border)); }
.issue-button:hover, .issue-button[aria-pressed=true] { border-color: var(--danger); background: color-mix(in srgb,var(--danger) 12%,var(--surface-raised)); }
.text-button { border: 0; background: transparent; color: var(--accent); padding: 5px; font-size: 13px; }
select { font: inherit; color: var(--fg); padding: 6px; }
.sort-controls { gap: 0; font-size: 13px; }
.sort-controls select { border: none; min-height: 34px; }
.sort-controls button { min-width: 32px; font-size: 17px; color: var(--fg); }
.primary-filters { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); padding: 16px; gap: 14px; }
.check { font-size: 13px; }
.check input { width: 16px; height: 16px; accent-color: var(--accent); }
.filter-chip { background: var(--accent-muted); color: var(--accent); border: 0; border-radius: 7px; padding: 6px 10px; overflow-wrap: anywhere; font-size: 13px; }
.scope-note, .lookup-warning { color: var(--fg-muted); font-size: 13px; }
.device-list { display: block; width: 100%; text-align: left; overflow: clip; scroll-margin-top: 12px; }
.device-list thead, .device-entry, .preview-row, .device-preview { display: block; }
.device-list th, .device-row td { padding: 0; font-weight: inherit; text-align: inherit; }
.column-headings, .device-row {
  display: grid;
  grid-template-columns: minmax(0,1.5fr) minmax(0,.72fr) minmax(0,1.1fr) minmax(0,.9fr) 66px;
  gap: 14px;
  align-items: center;
  padding: 9px 16px;
  overflow-wrap: anywhere;
}
.column-headings { font-size: 12px; color: var(--fg-muted); font-weight: 600; background: color-mix(in srgb,var(--surface) 65%,var(--surface-raised)); }
.device-entry { border-top: 1px solid var(--border-muted); }
.device-row { min-height: 60px; cursor: pointer; }
.device-row:hover, .device-row.expanded { background: color-mix(in srgb,var(--accent-muted) 32%,var(--surface-raised)); }
.identity, .identity>div { min-width: 0; }
.device-name { font-weight: 600; }
.expand-button {
  border: 0; display: grid; place-items: center; color: var(--accent); padding: 0;
  width: 32px; height: 32px; flex: none; border-radius: 9px;
  background: color-mix(in srgb,var(--accent-muted) 64%,var(--surface-raised));
}
.disclosure, .expanded .type-icon, .expand-button:is(:hover,:focus-visible) .type-icon { display: none; }
.expanded .disclosure, .expand-button:is(:hover,:focus-visible) .disclosure { display: block; }
.expanded .disclosure { transform: rotate(90deg); }
.secondary { display: block; font-size: 12px; color: var(--fg-muted); margin-top: 2px; }
.device-type { font-size: 13px; }
.mono { font-family: ui-monospace,Consolas,monospace; font-size: 13px; overflow-wrap: anywhere; }
.extra-ips { margin-left: 6px; color: var(--fg-muted); font-size: 12px; }
.address-line { display: block; }
.health { display: inline-flex; align-items: center; gap: 5px; font-size: 13px; }
.health>span { font-size: 9px; }
.success { color: var(--success); }
.danger { color: var(--danger); }
.neutral { color: var(--fg-muted); }
.details-button { padding: 6px; font-size: 13px; color: var(--accent); }
.details-button:hover { text-decoration: underline; }
.device-warning { display: block; font-size: 12px; color: var(--theme-warning); margin-top: 2px; }
.inventory-utility a { color: var(--accent); font-size: 13px; text-decoration: underline; text-underline-offset: 3px; }
.device-preview{padding:18px 20px 18px 60px;background:var(--surface);border-top:1px solid var(--border-muted)}
.preview-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px 24px;margin:0}
.preview-grid>div{min-width:0}
dt{font-size:13px;color:var(--fg-muted);margin-bottom:6px}
dd{margin:0;font-size:14px;overflow-wrap:anywhere}
.preview-address+.preview-address{margin-top:10px}
.preview-address .secondary{margin-top:0}
.preview-organization{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:24px;font-size:13px;color:var(--fg-muted)}
.tag-label{padding:3px 8px;background:var(--surface-raised);border-radius:5px}
.notes{width:100%;white-space:pre-wrap;margin:0;overflow-wrap:anywhere}
.preview-footer{justify-content:space-between;margin-top:18px;font-size:12px}
.notice{margin:0 0 20px;border-left:3px solid var(--theme-warning,#9d6400);padding:8px 12px;font-size:14px;overflow-wrap:anywhere}
.notice a{color:var(--accent);text-decoration:underline}
.empty-state{text-align:center;padding:48px 24px;color:var(--fg-muted)}
.empty-state h2{font-size:20px;color:var(--fg)}
.empty-state .ui-button{margin:auto}
.table-footer{padding:14px 0;justify-content:space-between;font-size:13px}
.pagination{margin-left:auto;gap:12px}
.pagination .ui-button{font-size:13px}
.mobile-type{display:none}


@media(max-width:970px) {
  .column-headings,.device-row { grid-template-columns: minmax(0,1.4fr) minmax(0,1fr) minmax(0,.9fr) 62px; gap: 8px; padding-inline: 12px; }
  .type-heading, .device-type { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .mobile-type { display: block; }
  .primary-filters, .preview-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
}
@media(max-width:760px) {
  .inventory-page { gap: 14px; }
  .page-heading { flex-direction: row; align-items: center; flex-wrap: wrap; }
  .device-preview { padding: 16px; }
  .pagination { margin-left: 0; flex-wrap: wrap; }
  .inventory-toolbar { gap: 8px; }
}
@media(max-width:600px) {
  .scope-controls, .search-field { flex-basis: 100%; }
  .scope-controls button { flex: 1; }
  .sort-controls { margin-left: auto; }
  .inventory-toolbar .ui-button { padding-inline: 8px; gap: 5px; }
  .device-list thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .device-row { grid-template-columns: minmax(0,1fr) 104px; padding: 10px 12px; gap: 2px 6px; }
  .identity { grid-area: 1 / 1; }
  .identity .hostname, .identity .mobile-type { display: inline; }
  .device-name { display: block; }
  .hostname + .mobile-type::before { content: " · "; }
  .address-cell .secondary { display: inline; margin-left: 6px; }
  .device-row .address-cell { grid-area: 2 / 1; padding-left: 40px; }
  .health-cell { grid-area: 1 / 2; }
  .device-actions { grid-area: 2 / 2; justify-self: start; }
  .primary-filters { padding: 12px; gap: 12px; }
  .device-entry:first-child { border: 0; }
  .pagination label { width: 100%; }
}
@media(max-width:420px) {
  .preview-grid { grid-template-columns: 1fr; }
  .address-cell .secondary { display: block; margin-left: 0; }
  .inventory-toolbar .ui-button>svg:first-child { display: none; }
  .inventory-toolbar { gap: 6px; }
  .sort-controls select { max-width: 86px; }
}
@media(pointer:coarse) {
  .expand-button,.text-button,.details-button,.scope-controls button,.sort-controls select { min-height: 44px; }
  .search-field input { min-height: 44px; font-size: 16px; }
}
</style>
