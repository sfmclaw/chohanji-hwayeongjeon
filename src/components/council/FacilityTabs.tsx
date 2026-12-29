import React from 'react';
import {
  Anvil,
  ArrowRight,
  Gem,
  Heart,
  MessageCircle,
  Shield,
  ShieldAlert,
  Sparkles,
  Sword,
  Zap,
} from 'lucide-react';
import { getStageByChapter } from '../../data/campaigns';
import { FACTION_LABELS, OFFICER_MAP } from '../../data/officers';
import {
  BLACKSMITH_ITEMS,
  CLASS_PROMOTION_COSTS,
  CLASS_PROMOTION_TREE,
  CONSUMABLE_DEFS,
  COURT_RANK_MAP,
  COURT_RANKS,
  DUAL_BOND_SKILLS,
  EQUIPMENT_MAP,
  FORGE_COSTS,
  getNextCourtRank,
  getPromotedClassTitle,
  MAX_FORGE_LEVEL,
} from '../../data/progression';
import { TREASURE_MAP } from '../../data/treasures';
import {
  BOND_LEVEL_LABELS,
  computeDomesticBonuses,
  computeGarrisonEffects,
  createDefaultOfficerProgress,
  getBondAssistRate,
  getDiscountedPrice,
} from '../../engine/domesticEngine';
import type { ConsumableId, EquipmentItem, EquipmentSlot, GameState, Officer } from '../../types/game';
import { OfficerPortraitImg } from './OfficerPortraitImg';

function getItemTier(price: number): { key: 'common' | 'rare' | 'legend'; label: string } {
  if (price >= 480) return { key: 'legend', label: '신품' };
  if (price >= 290) return { key: 'rare', label: '명품' };
  return { key: 'common', label: '범품' };
}

function statLabel(k: string): string {
  return k === 'ldr' ? '통' : k === 'war' ? '무' : k === 'int' ? '지' : k === 'pol' ? '정' : '매';
}

function formatBonusMap(item: EquipmentItem): string {
  const parts = Object.entries(item.bonus).map(([k, v]) => `${statLabel(k)}+${v}`);
  if (item.troopBonus) parts.push(`병력+${item.troopBonus}`);
  if (item.moveBonus) parts.push(`이동+${item.moveBonus}`);
  return parts.join(' ');
}

function computePowerScore(item?: EquipmentItem): number {
  if (!item) return 0;
  const statSum = Object.values(item.bonus).reduce((s, v) => s + (v ?? 0), 0);
  return statSum * 10 + (item.troopBonus ?? 0) * 0.04 + (item.moveBonus ?? 0) * 60;
}

interface BlacksmithTabProps {
  state: GameState;
  adjutant: Officer;
  shopSlot: EquipmentSlot;
  onChangeSlot: (slot: EquipmentSlot) => void;
  onBuyEquipment: (itemId: string) => void;
  onBuyAndEquip: (officerId: string, itemId: string) => void;
  onEquipBlacksmith: (officerId: string, itemId: string) => void;
  onAutoEquipBest: (officerId: string) => void;
  onForgeEquipment: (officerId: string, slot: 'weapon' | 'armor') => void;
  onBuyConsumable: (id: ConsumableId) => void;
  onEquipTreasure: (officerId: string, treasureId: string) => void;
}

export const BlacksmithTab: React.FC<BlacksmithTabProps> = ({
  state,
  adjutant,
  shopSlot,
  onChangeSlot,
  onBuyEquipment,
  onBuyAndEquip,
  onEquipBlacksmith,
  onAutoEquipBest,
  onForgeEquipment,
  onBuyConsumable,
  onEquipTreasure,
}) => {
  const prog = state.officerProgress[adjutant.id] ?? createDefaultOfficerProgress(adjutant.id, state.domestic.training);
  const wpnItem = prog.equipment.weapon ? EQUIPMENT_MAP[prog.equipment.weapon] : undefined;
  const armItem = prog.equipment.armor ? EQUIPMENT_MAP[prog.equipment.armor] : undefined;
  const trId = state.equippedTreasures[adjutant.id];
  const bonuses = computeDomesticBonuses(state.domestic);
  const garrisonExtraDiscount = computeGarrisonEffects(state).extraShopDiscountPct;
  const totalShopDiscountPct = Math.min(20, bonuses.shopDiscountPct + garrisonExtraDiscount);
  const currentEquippedInShopSlot = prog.equipment[shopSlot] ? EQUIPMENT_MAP[prog.equipment[shopSlot]!] : undefined;
  const totalStockCount = Object.values(state.equipmentStock).reduce((s, n) => s + n, 0);

  return (
    <div className="camp-section-body">
      {/* 5성 담금질 모루 패널 */}
      <div id="forge-anvil-panel" className="camp-forge-box forge-anvil-panel">
        <div className="forge-head-row">
          <div>
            <strong className="forge-title">
              <Anvil size={15} /> {adjutant.name} 장비 담금질 (최대 +{MAX_FORGE_LEVEL})
            </strong>
            <div className="forge-sub">
              {totalShopDiscountPct > 0
                ? `상업 ${state.domestic.commerce}${garrisonExtraDiscount > 0 ? ` + 경조부 ${garrisonExtraDiscount}%` : ''} 달성! 전 품목 -${totalShopDiscountPct}% 할인 적용중`
                : '상업 70 이상 달성 시 대장간·군수고 5% 할인 (90 이상 10% · 경조부 파견 시 추가 5%)'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {totalShopDiscountPct > 0 && (
              <span className="discount-seal-pill">-{totalShopDiscountPct}% 할인</span>
            )}
            <button
              id="btn-auto-equip-best"
              type="button"
              className="btn-koei btn-koei-sm btn-koei-jade"
              disabled={totalStockCount <= 0}
              onClick={() => onAutoEquipBest(adjutant.id)}
            >
              <Zap size={12} /> 보유 재고 자동 장착 ({totalStockCount})
            </button>
          </div>
        </div>

        <div className="forge-slots-grid">
          <div className="forge-slot-card">
            <div className="forge-slot-top">
              <span><Sword size={12} /> 무기: <strong>{wpnItem?.name ?? '미장착'}</strong></span>
              <span className="forge-stars">
                {'★'.repeat(prog.weaponForge)}{'☆'.repeat(MAX_FORGE_LEVEL - prog.weaponForge)}
              </span>
            </div>
            <div className="forge-delta">다음 단계: 무력 +3 · 지력 +2</div>
            <button
              id="btn-forge-weapon"
              type="button"
              className="btn-koei btn-koei-sm btn-koei-primary"
              style={{ width: '100%' }}
              disabled={!wpnItem || prog.weaponForge >= MAX_FORGE_LEVEL || state.domestic.gold < (FORGE_COSTS[prog.weaponForge] ?? 9999)}
              onClick={() => onForgeEquipment(adjutant.id, 'weapon')}
            >
              <Anvil size={13} /> 무기 담금질{' '}
              {wpnItem && prog.weaponForge < MAX_FORGE_LEVEL ? `(${FORGE_COSTS[prog.weaponForge]}냥)` : wpnItem ? '(완료)' : '(장착 필요)'}
            </button>
          </div>

          <div className="forge-slot-card">
            <div className="forge-slot-top">
              <span><Shield size={12} /> 갑옷: <strong>{armItem?.name ?? '미장착'}</strong></span>
              <span className="forge-stars">
                {'★'.repeat(prog.armorForge)}{'☆'.repeat(MAX_FORGE_LEVEL - prog.armorForge)}
              </span>
            </div>
            <div className="forge-delta">다음 단계: 통솔 +3 · 최대 병력 +220명</div>
            <button
              id="btn-forge-armor"
              type="button"
              className="btn-koei btn-koei-sm btn-koei-jade"
              style={{ width: '100%' }}
              disabled={!armItem || prog.armorForge >= MAX_FORGE_LEVEL || state.domestic.gold < (FORGE_COSTS[prog.armorForge] ?? 9999)}
              onClick={() => onForgeEquipment(adjutant.id, 'armor')}
            >
              갑옷 담금질{' '}
              {armItem && prog.armorForge < MAX_FORGE_LEVEL ? `(${FORGE_COSTS[prog.armorForge]}냥)` : armItem ? '(완료)' : '(장착 필요)'}
            </button>
          </div>
        </div>

        <div className="treasure-assign-row">
          <span style={{ color: '#ebd08c' }}><Gem size={13} style={{ verticalAlign: 'middle' }} /> 명보물 하사:</span>
          <select
            className="codex-input"
            style={{ width: 'auto', minWidth: 200, flex: 1 }}
            value={trId ?? ''}
            onChange={(e) => e.target.value && onEquipTreasure(adjutant.id, e.target.value)}
          >
            <option value="">명보물 선택 ({state.ownedTreasureIds.length}종 보유)</option>
            {state.ownedTreasureIds.map((tid) => {
              const t = TREASURE_MAP[tid];
              if (!t) return null;
              return <option key={tid} value={tid}>{t.name} ({t.specialEffect})</option>;
            })}
          </select>
        </div>
      </div>

      {/* 슬롯 필터 */}
      <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
        {([
          ['weapon', '무기 (6종)', <Sword key="w" size={12} />],
          ['armor', '갑옷 (6종)', <Shield key="a" size={12} />],
          ['mount', '군마 (6종)', <Zap key="m" size={12} />],
        ] as Array<[EquipmentSlot, string, React.ReactNode]>).map(([sl, label, icon]) => (
          <button
            key={sl}
            type="button"
            className={`filter-chip ${shopSlot === sl ? 'active' : ''}`}
            onClick={() => onChangeSlot(sl)}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>{icon}{label}</span>
          </button>
        ))}
      </div>

      {/* 등급 테두리 + 장착 대비 증감 비교 + 원클릭 구매·장착 */}
      <div className="equipment-grid">
        {BLACKSMITH_ITEMS.filter((it) => it.slot === shopSlot).map((item) => {
          const stock = state.equipmentStock[item.id] ?? 0;
          const equippedHere = prog.equipment[item.slot] === item.id;
          const tier = getItemTier(item.price);
          const finalPrice = getDiscountedPrice(item.price, state.domestic.commerce, garrisonExtraDiscount);
          const powerDelta = Math.round(computePowerScore(item) - computePowerScore(currentEquippedInShopSlot));
          return (
            <div key={item.id} className={`equipment-card tier-${tier.key} ${equippedHere ? 'is-equipped-card' : ''}`}>
              <div className="equip-card-top">
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  <span className={`tier-badge tier-${tier.key}`}>{tier.label}</span>
                  <strong className="equip-card-name">{item.name}</strong>
                </div>
                <span className="equip-card-price">
                  {finalPrice < item.price && <del className="price-orig">{item.price}</del>}
                  {finalPrice}냥
                </span>
              </div>
              <div className="equip-card-stats">
                <span>{formatBonusMap(item)}</span>
                {!equippedHere && (
                  <em className={powerDelta >= 0 ? 'delta-up' : 'delta-down'}>
                    {powerDelta >= 0 ? `장착 대비 ▲+${powerDelta}` : `▼${powerDelta}`}
                  </em>
                )}
              </div>
              <div className="equip-card-desc">{item.description}</div>
              <div className="equip-card-actions">
                <span style={{ fontSize: '0.7rem', color: '#d6c5a3' }}>재고 {stock}</span>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  <button
                    id={`btn-buy-${item.id}`}
                    type="button"
                    className="btn-koei btn-koei-sm"
                    disabled={state.domestic.gold < finalPrice}
                    onClick={() => onBuyEquipment(item.id)}
                  >
                    구매
                  </button>
                  <button
                    type="button"
                    className="btn-koei btn-koei-sm btn-koei-jade"
                    disabled={stock <= 0 || equippedHere}
                    onClick={() => onEquipBlacksmith(adjutant.id, item.id)}
                  >
                    {equippedHere ? '장착중' : '장착'}
                  </button>
                  {!equippedHere && (
                    <button
                      type="button"
                      className="btn-koei btn-koei-sm btn-koei-primary"
                      disabled={stock <= 0 && state.domestic.gold < finalPrice}
                      onClick={() => onBuyAndEquip(adjutant.id, item.id)}
                    >
                      {stock > 0 ? '즉시장착' : '구매·장착'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* 군수 소모품 5종 */}
      <h4 className="camp-sub-heading">군수 소모품 상점 (전장 휴대 가방 · 전직인수)</h4>
      <div className="consumable-grid">
        {CONSUMABLE_DEFS.map((c) => {
          const finalPrice = getDiscountedPrice(c.price, state.domestic.commerce, garrisonExtraDiscount);
          return (
            <div key={c.id} className="equipment-card consumable-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
                <strong style={{ fontSize: '0.84rem', color: '#fff3d1' }}>{c.name}</strong>
                <span style={{ fontSize: '0.72rem', color: '#ebd08c' }}>보유 {state.consumables[c.id] ?? 0}</span>
              </div>
              <div style={{ fontSize: '0.7rem', color: '#bfb098', margin: '3px 0 6px', flex: 1 }}>{c.description}</div>
              <button
                type="button"
                className="btn-koei btn-koei-sm"
                style={{ width: '100%' }}
                disabled={state.domestic.gold < finalPrice}
                onClick={() => onBuyConsumable(c.id)}
              >
                구매 ({finalPrice}냥)
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface PromotionTabProps {
  state: GameState;
  adjutant: Officer;
  onPromoteRank: (officerId: string) => void;
  onPromoteClass: (officerId: string) => void;
}

export const PromotionTab: React.FC<PromotionTabProps> = ({
  state,
  adjutant,
  onPromoteRank,
  onPromoteClass,
}) => {
  const prog = state.officerProgress[adjutant.id] ?? createDefaultOfficerProgress(adjutant.id, state.domestic.training);
  const rankDef = COURT_RANK_MAP[prog.rankId];
  const nextRank = getNextCourtRank(prog.rankId);
  const classTitle = getPromotedClassTitle(adjutant.unitClass, prog.classTier);
  const classTree = CLASS_PROMOTION_TREE[adjutant.unitClass];

  return (
    <div className="camp-section-body">
      {prog.level < 4 && (
        <div className="promo-beginner-hint">
          💡 입문 안내: 전장에서 싸워 <strong>Lv.4</strong>가 되면 첫 관직 승진이, <strong>Lv.8</strong>이 되면 상위 병과 전직이 열립니다. 지금은 바로 출진하셔도 좋습니다!
        </div>
      )}
      <div className="camp-forge-box">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <div style={{ fontSize: '0.74rem', color: '#c9a050' }}>5단계 관직 교지 서임 (최대 지휘 병력 확장)</div>
            <strong style={{ fontFamily: 'var(--font-serif)', color: '#fff3d1', fontSize: '1.05rem' }}>
              {adjutant.name} — 현재: {rankDef?.title} (Lv.{prog.level})
            </strong>
          </div>
          {nextRank ? (
            <button
              id="btn-promote-rank"
              type="button"
              className="btn-koei btn-koei-sm btn-koei-primary"
              disabled={prog.level < nextRank.minLevel || state.domestic.gold < nextRank.costGold}
              onClick={() => onPromoteRank(adjutant.id)}
            >
              「{nextRank.title}」 승진 (Lv.{nextRank.minLevel} · {nextRank.costGold}냥)
            </button>
          ) : (
            <span className="deploy-pill">최고 관직 달성</span>
          )}
        </div>

        <div className="rank-ladder">
          {COURT_RANKS.map((r) => {
            const active = r.id === prog.rankId;
            const unlocked = r.order <= (rankDef?.order ?? 0);
            const bonusText = r.bonus.ldr
              ? `통+${r.bonus.ldr} 무+${r.bonus.war} 지+${r.bonus.int}`
              : '초임 직위';
            const lvPct = Math.min(100, Math.round((prog.level / Math.max(1, r.minLevel)) * 100));
            return (
              <div key={r.id} className={`rank-step ${active ? 'current' : unlocked ? 'done' : ''}`}>
                <span className="rank-hanja">{r.hanja}</span>
                <strong>{r.title.split(' · ')[0]}</strong>
                <span>Lv.{r.minLevel}+ · {r.maxTroops.toLocaleString()}명</span>
                <small>{bonusText}</small>
                <div className="camp-mini-bar">
                  <div style={{ width: `${lvPct}%`, background: unlocked ? '#6cd49b' : '#c9a050' }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3단 병과 전직 트리 */}
      <div className="camp-forge-box" style={{ marginTop: 4 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <div>
            <div style={{ fontSize: '0.74rem', color: '#c9a050' }}>
              9병과 × 3단 전직 트리 (보유 전직인수: {state.consumables.promotion_seal ?? 0}개)
            </div>
            <strong style={{ fontFamily: 'var(--font-serif)', color: '#fff3d1' }}>
              현재 병과: {classTitle} ({prog.classTier}단)
            </strong>
          </div>
          {prog.classTier < 3 ? (
            (() => {
              const targetTier = (prog.classTier + 1) as 2 | 3;
              const req = CLASS_PROMOTION_COSTS[targetTier];
              return (
                <button
                  id="btn-promote-class"
                  type="button"
                  className="btn-koei btn-koei-sm btn-koei-jade"
                  disabled={
                    prog.level < req.minLevel ||
                    (state.consumables.promotion_seal ?? 0) < req.seals ||
                    state.domestic.gold < req.gold
                  }
                  onClick={() => onPromoteClass(adjutant.id)}
                >
                  {targetTier}단 전직 (Lv.{req.minLevel} · 인수{req.seals} · {req.gold}냥)
                </button>
              );
            })()
          ) : (
            <span className="deploy-pill">궁극 전직 완료</span>
          )}
        </div>

        <div className="promotion-tree-arrows">
          {classTree.map((tierDef, idx) => {
            const isCurrent = prog.classTier === tierDef.tier;
            return (
              <React.Fragment key={tierDef.tier}>
                <div className={`promo-node ${isCurrent ? 'active' : prog.classTier > tierDef.tier ? 'done' : ''}`}>
                  <div className="promo-node-head">
                    <span>{tierDef.tier}단 · {tierDef.hanja}</span>
                    {isCurrent && <span className="deploy-pill">현재</span>}
                  </div>
                  <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '1rem', color: '#fff3d1' }}>
                    {tierDef.name}
                  </strong>
                  <div style={{ fontSize: '0.72rem', color: '#8ad9ec', margin: '4px 0' }}>
                    공격×{tierDef.atkMult.toFixed(2)} · 계략×{tierDef.stratagemMult.toFixed(2)}
                    {tierDef.moveBonus ? ` · 이동+${tierDef.moveBonus}` : ''}
                    {tierDef.rangeBonus ? ` · 사거리+${tierDef.rangeBonus}` : ''}
                    {tierDef.troopBonus ? ` · 병력+${tierDef.troopBonus}` : ''}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#bfb098' }}>{tierDef.description}</div>
                </div>
                {idx < 2 && (
                  <div className="promo-arrow-sep" aria-hidden="true">
                    <ArrowRight size={18} />
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
};

interface PrisonTabProps {
  state: GameState;
  onOpenPrisoner: (officerId: string) => void;
}

export const PrisonTab: React.FC<PrisonTabProps> = ({ state, onOpenPrisoner }) => {
  const stage = getStageByChapter(state.chapter);
  const enemySpawns = state.faction === 'chu' ? stage.chuEnemies : stage.hanEnemies;
  const wantedTargets = enemySpawns
    .map((sp) => OFFICER_MAP[sp.officerId])
    .filter((o): o is Officer => Boolean(o) && !state.recruitedIds.includes(o.id) && o.id !== 'xiangyu' && o.id !== 'liubang');
  const diploTarget = OFFICER_MAP[stage.diplomacyTargetId];

  if (state.captives.length > 0) {
    return (
      <div className="camp-section-body">
        <div className="camp-card-list">
          {state.captives.map((cap) => {
            const off = OFFICER_MAP[cap.officerId];
            if (!off) return null;
            return (
              <div key={cap.officerId} className="camp-item-row prisoner-row">
                <OfficerPortraitImg src={off.bustUrl} alt={off.name} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <strong style={{ fontFamily: 'var(--font-serif)', color: '#fff3d1' }}>
                      {off.name} ({FACTION_LABELS[off.faction]})
                    </strong>
                    <span className="faction-badge faction-neutral">제{cap.capturedChapter}장 생포</span>
                  </div>
                  <div style={{ fontSize: '0.73rem', color: '#c2b296', marginTop: 3 }}>
                    저항도 {cap.resistance}/100 ({cap.resistance <= 65 ? '황금 예우 즉시 귀순 가능' : '설전 또는 예우 2회 권장'})
                  </div>
                  <div className="camp-mini-bar">
                    <div
                      style={{
                        width: `${cap.resistance}%`,
                        background: cap.resistance <= 65 ? '#55c782' : '#d9694a',
                      }}
                    />
                  </div>
                </div>
                <button
                  id={`btn-interrogate-${cap.officerId}`}
                  type="button"
                  className="btn-koei btn-koei-sm btn-koei-primary"
                  onClick={() => onOpenPrisoner(cap.officerId)}
                >
                  1:1 심문 · 회유
                </button>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="camp-section-body">
      <div className="prison-guide-strip">
        <ShieldAlert size={20} style={{ color: '#ebd08c', flexShrink: 0 }} />
        <div>
          <strong>현재 수감 중인 포로가 없습니다 — 제{stage.chapter}장 생포·회유 수배첩</strong>
          <p>
            거리 1 인접 <strong>단기접전 승리 시 100% 생포</strong>, <strong>배후 기습 격파 65%</strong>, 일반 격파 40% 확률로 포로를 압송합니다.
          </p>
        </div>
      </div>

      <div className="wanted-grid">
        {diploTarget && !state.recruitedIds.includes(diploTarget.id) && (
          <div className="wanted-card is-diplo">
            <OfficerPortraitImg src={diploTarget.bustUrl} alt={diploTarget.name} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="wanted-tag diplo">예부 외교 대상</div>
              <strong>{diploTarget.name}</strong>
              <div className="wanted-meta">{diploTarget.epithet}</div>
              {diploTarget.treasureId && TREASURE_MAP[diploTarget.treasureId] && (
                <div className="wanted-treasure">
                  <Gem size={11} /> {TREASURE_MAP[diploTarget.treasureId].name}
                </div>
              )}
            </div>
          </div>
        )}
        {wantedTargets.map((off) => {
          const tr = off.treasureId ? TREASURE_MAP[off.treasureId] : undefined;
          return (
            <div key={off.id} className="wanted-card">
              <OfficerPortraitImg src={off.bustUrl} alt={off.name} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="wanted-tag">
                  {off.isFullBody ? '여걸 · 생포 가능' : '명장 · 생포 가능'}
                </div>
                <strong>{off.name}</strong>
                <div className="wanted-meta">무{off.stats.war} · 지{off.stats.int} · 매{off.stats.cha}</div>
                {tr && (
                  <div className="wanted-treasure">
                    <Gem size={11} /> {tr.name}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface BondGardenTabProps {
  state: GameState;
  adjutant: Officer;
  onOpenBond: (officerId: string) => void;
  onSwearDual: (dualSkillId: string) => void;
}

export const BondGardenTab: React.FC<BondGardenTabProps> = ({
  state,
  adjutant,
  onOpenBond,
  onSwearDual,
}) => {
  const bond = state.bonds[adjutant.id] ?? { officerId: adjutant.id, points: 10, level: 1 as const, conversationsDone: 0 };
  const assistPct = Math.round(getBondAssistRate(bond.level) * 100);

  return (
    <div className="camp-section-body">
      <div className="camp-forge-box bond-hero-box">
        <div className="bond-hero-top">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <OfficerPortraitImg src={adjutant.bustUrl} alt={adjutant.name} className="bond-hero-thumb" />
            <div>
              <strong style={{ fontFamily: 'var(--font-serif)', color: '#fff3d1', fontSize: '1.02rem' }}>
                <Heart size={13} style={{ color: '#f29bc0', verticalAlign: 'middle' }} /> {adjutant.name} — {BOND_LEVEL_LABELS[bond.level]}
              </strong>
              <div style={{ fontSize: '0.74rem', color: '#e6c5d4' }}>
                인연 {bond.points}/100 · 현재 전장 협동 지원율 <strong>{assistPct}%</strong>
              </div>
            </div>
          </div>
          <button
            id="btn-open-bond"
            type="button"
            className="btn-koei btn-koei-sm btn-koei-primary"
            disabled={state.domestic.actionPoints <= 0}
            onClick={() => onOpenBond(adjutant.id)}
          >
            <MessageCircle size={13} /> 화원 인연 담소 (AP -1)
          </button>
        </div>

        {/* 4단계 인연 진척 게이지 */}
        <div className="bond-step-track">
          {([
            [1, 'Lv.1 지면', '0%'],
            [2, 'Lv.2 막역', '18%'],
            [3, 'Lv.3 신뢰', '28%'],
            [4, 'Lv.4 천명지교', '40% · 합체'],
          ] as Array<[number, string, string]>).map(([lv, label, rate]) => (
            <div key={lv} className={`bond-step-pill ${bond.level >= lv ? 'reached' : ''}`}>
              <strong>{label}</strong>
              <small>{rate}</small>
            </div>
          ))}
        </div>
      </div>

      {/* 8쌍 합체 오의 2인 초상 카드 */}
      <div className="equipment-grid">
        {DUAL_BOND_SKILLS.map((ds) => {
          const [a, b] = ds.partners;
          const offA = OFFICER_MAP[a];
          const offB = OFFICER_MAP[b];
          const hasA = state.recruitedIds.includes(a);
          const hasB = state.recruitedIds.includes(b);
          const bondA = state.bonds[a] ?? { points: 0, level: 1 as const };
          const bondB = state.bonds[b] ?? { points: 0, level: 1 as const };
          const sworn = state.swornDualIds.includes(ds.id);
          const ready = hasA && hasB && bondA.level >= 4 && bondB.level >= 4;

          return (
            <div key={ds.id} className={`equipment-card dual-bond-card ${sworn ? 'is-sworn' : ready ? 'is-ready' : ''}`}>
              <div className="dual-pair-header">
                <div className="dual-portraits">
                  <div className={`dual-avatar ${hasA ? '' : 'missing'}`}>
                    {offA && <OfficerPortraitImg src={offA.bustUrl} alt={offA.name} />}
                  </div>
                  <span className="dual-link-icon"><Sparkles size={13} /></span>
                  <div className={`dual-avatar ${hasB ? '' : 'missing'}`}>
                    {offB && <OfficerPortraitImg src={offB.bustUrl} alt={offB.name} />}
                  </div>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
                    <strong className="dual-skill-name">{ds.name}</strong>
                    <span className={`dual-status-tag ${sworn ? 'sworn' : ready ? 'ready' : ''}`}>
                      {sworn ? '서약완료' : ready ? '서약가능' : '연환오의'}
                    </span>
                  </div>
                  <div className="dual-hanja">
                    {ds.hanja} · 위력 {ds.powerTroops.toLocaleString()}명
                  </div>
                </div>
              </div>

              <div className="dual-bars-row">
                <div>
                  <span>{offA?.name} Lv.{bondA.level}</span>
                  <div className="camp-mini-bar">
                    <div style={{ width: `${bondA.points}%`, background: hasA ? '#f29bc0' : '#5e5045' }} />
                  </div>
                </div>
                <div>
                  <span>{offB?.name} Lv.{bondB.level}</span>
                  <div className="camp-mini-bar">
                    <div style={{ width: `${bondB.points}%`, background: hasB ? '#f29bc0' : '#5e5045' }} />
                  </div>
                </div>
              </div>

              <div className="equip-card-desc" style={{ marginTop: 4 }}>{ds.description}</div>
              <button
                type="button"
                className={`btn-koei btn-koei-sm ${sworn ? '' : ready ? 'btn-koei-primary' : 'btn-koei-jade'}`}
                style={{ width: '100%' }}
                disabled={sworn || !ready}
                onClick={() => onSwearDual(ds.id)}
              >
                {sworn ? '천명지교 서약 완료' : !(hasA && hasB) ? '두 무장 모두 합류 필요' : !ready ? '양측 인연 Lv.4 필요' : '천명지교 서약'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
