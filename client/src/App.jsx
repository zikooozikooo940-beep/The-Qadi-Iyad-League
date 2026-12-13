import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, ArrowLeft, ArrowUpLeft, CalendarDays, ChevronDown, Crown, Instagram, Menu, Shield, Sparkles, Trophy, Users, X } from 'lucide-react';
import fallbackTeams from './data.js';
import { callRpc, consumeAuthRedirect, deleteRows, hasAdminSession, insertRow, requestPasswordRecovery, selectRows, signInAdmin, signOutAdmin, supabaseConfigured, updatePassword, updateRows, uploadMatchVideo } from './lib/supabaseRest.js';

const crestBySlug = {
  'al-mujahidoun':`${import.meta.env.BASE_URL}logos/al-mujahidoun.png`,'tareeq-al-rahma':`${import.meta.env.BASE_URL}logos/tareeq-al-rahma.png`,
  'usud-al-tawhid':`${import.meta.env.BASE_URL}logos/usud-al-tawhid.png`,'suqur-al-islam':`${import.meta.env.BASE_URL}logos/suqur-al-islam.png`,
  'fajr-al-umma':`${import.meta.env.BASE_URL}logos/fajr-al-umma.png`,'ahl-al-azima':`${import.meta.env.BASE_URL}logos/ahl-al-azima.png`,
  'anwar-al-huda':`${import.meta.env.BASE_URL}logos/anwar-al-huda.png`,'al-noor-al-mubeen':`${import.meta.env.BASE_URL}logos/al-noor-al-mubeen.png`,
  'jeel-al-quran':`${import.meta.env.BASE_URL}logos/jeel-al-quran.png`,'rayat-al-haq':`${import.meta.env.BASE_URL}logos/rayat-al-haq.png`,
  'fursan-al-iman':`${import.meta.env.BASE_URL}logos/fursan-al-iman.png`,'noor-al-huda':`${import.meta.env.BASE_URL}logos/noor-al-huda.png`
};
const rounds = [['Preliminary','الدور التمهيدي'],['Quarter','ربع النهائي'],['Semi','نصف النهائي'],['Final','النهائي']];
const durationLabel = minutes => minutes < 60 ? `${minutes} ${minutes===1?'دقيقة':'دقائق'}` : minutes===60 ? 'ساعة' : 'ساعتان';
const matchLegLabel = match => match.round==='Preliminary' ? (match.legType==='1st Leg'?'ذهاب':match.legType==='2nd Leg'?'إياب':'') : '';

function teamFromDb(team) {
  if (!team) return null;
  const officialName = fallbackTeams.find(item => item.slug === team.slug)?.name;
  return { ...team, name: officialName || team.name, _id: team.id, logoUrl: team.logo_url || '', isPlaceholder: team.is_placeholder, players: (team.players || []).map(player => ({ ...player, _id: player.id, teamId: player.team_id, yellowCards: player.yellow_cards, redCards: player.red_cards, appearances: player.appearances || 0, minutesPlayed: player.minutes_played || 0 })) };
}

function matchFromDb(match) {
  return { ...match, _id: match.id, legType: match.leg_type, tieId: match.tie_id, bracketSlot: match.bracket_slot,
    team1Id: teamFromDb(match.team1), team2Id: teamFromDb(match.team2), winnerId: teamFromDb(match.winner),
    team1Score: match.team1_score, team2Score: match.team2_score, team1Penalties: match.team1_penalties, team2Penalties: match.team2_penalties, matchDate: match.match_date, videoUrl: match.video_url };
}

function playerFromDb(player) {
  return { ...player, _id: player.id, teamId: player.team, yellowCards: player.yellow_cards, redCards: player.red_cards, appearances: player.appearances || 0, minutesPlayed: player.minutes_played || 0 };
}

function Crest({ team, large=false }) {
  const [failed, setFailed] = useState(false);
  const src = crestBySlug[team?.slug] || team?.logoUrl;
  return <div className={`crest ${large?'crest-large':''}`}>
    {src && !failed ? <img src={src} alt={`شعار ${team?.name || 'الفريق'}`} onError={()=>setFailed(true)} /> : <><span className="crest-star">✦</span><span className="crest-name">{team?.name?.slice(0,2) || '؟'}</span><span className="crest-ball">●</span></>}
  </div>;
}

function App() {
  const [teams, setTeams] = useState([]);
  const [matches, setMatches] = useState([]);
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const [playerQuery, setPlayerQuery] = useState('');
  const [selectedMatch, setSelectedMatch] = useState(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [passwordResetOpen, setPasswordResetOpen] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [error, setError] = useState('');
  const [maintenance, setMaintenance] = useState({ enabled: false, message: 'نعمل على تحديث الموقع، سنعود قريباً.', until: null });

  async function refresh() {
    try {
      if (!supabaseConfigured) throw new Error('SUPABASE_NOT_CONFIGURED');
      const [teamData, matchData, scorerData] = await Promise.all([
        selectRows('teams','select=*,players(*)&order=name.asc'),
        selectRows('matches','select=*,team1:teams!matches_team1_id_fkey(*),team2:teams!matches_team2_id_fkey(*),winner:teams!matches_winner_id_fkey(*)&order=bracket_slot.asc'),
        selectRows('players','select=*,team:teams(name)&goals=gt.0&order=goals.desc&limit=10')
      ]);
      const teamOrder = new Map(fallbackTeams.map((team, index) => [team.slug, index]));
      const mappedTeams = (teamData || []).map(teamFromDb).sort((a, b) => (teamOrder.get(a.slug) ?? 99) - (teamOrder.get(b.slug) ?? 99));
      setTeams(mappedTeams); setMatches((matchData || []).map(matchFromDb));
      setStats({ players: mappedTeams.reduce((sum, team) => sum + team.players.length, 0), topScorers: (scorerData || []).map(playerFromDb) }); setError('');
      try { const [settings] = await selectRows('site_settings', 'select=maintenance_enabled,maintenance_message,maintenance_until&id=eq.true'); if (settings) setMaintenance({ enabled: settings.maintenance_enabled && (!settings.maintenance_until || new Date(settings.maintenance_until).getTime() > Date.now()), message: settings.maintenance_message || '', until: settings.maintenance_until || null }); } catch { /* Optional until the settings migration is installed. */ }
    } catch (e) {
      if (!supabaseConfigured) {
        setTeams(fallbackTeams.map((team,i)=>({_id:`static-${i}`, ...team, players:team.players.map((name,j)=>({_id:`static-${i}-${j}`,name,goals:0,appearances:0,minutesPlayed:0,yellowCards:0,redCards:0}))})));
        setMatches([]); setStats({players:fallbackTeams.reduce((sum,t)=>sum+t.players.length,0),topScorers:[]}); setError('');
      } else setError(e.message);
    }
    finally { setLoading(false); }
  }
  useEffect(()=>{ if(consumeAuthRedirect()){setPasswordResetOpen(true);setAdminOpen(true)} refresh(); },[]);
  useEffect(()=>{if(!maintenance.until)return;const timer=setInterval(()=>{if(Date.now()>=new Date(maintenance.until).getTime())setMaintenance(current=>({...current,enabled:false}))},1000);return()=>clearInterval(timer)},[maintenance.until]);

  const scheduledMatches = useMemo(()=>matches.filter(m=>m.status!=='completed' && m.team1Id && m.team2Id).sort((a,b)=>new Date(a.matchDate||'9999-12-31')-new Date(b.matchDate||'9999-12-31')),[matches]);
  const scheduleGroups = useMemo(()=>{const groups=new Map();for(const match of scheduledMatches){const date=match.matchDate?new Date(match.matchDate):null;const key=date?[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-'):'unscheduled';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(match)}return [...groups.entries()]},[scheduledMatches]);
  const completed = matches.filter(m=>m.status==='completed').length;
  const matchingPlayers = useMemo(()=>{
    const query=playerQuery.trim().normalize('NFD').replace(/[\u064B-\u065F\u0670]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').toLocaleLowerCase('ar');
    if(query.length<2)return [];
    return teams.flatMap(team=>(team.players||[]).map(player=>({...player,teamName:team.name})))
      .filter(player=>player.name.normalize('NFD').replace(/[\u064B-\u065F\u0670]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').toLocaleLowerCase('ar').includes(query)).slice(0,8);
  },[teams,playerQuery]);

  return <div className="app-shell">
    <div className="ambient ambient-one"/><div className="ambient ambient-two"/>
    {maintenance.enabled && <section className="maintenance-page"><span className="admin-mark"><Shield/></span><span className="section-kicker">دوري القاضي عياض</span><h1>الموقع متوقف مؤقتاً</h1><p>{maintenance.message}</p><button className="button button-gold" onClick={()=>setAdminOpen(true)}>دخول المدير</button></section>}
    <header className={`topbar ${maintenance.enabled?'maintenance-hidden':''}`}>
      <a className="brand" href="#home" aria-label="الرئيسية"><span className="brand-mark"><Trophy size={20}/></span><span><b>دوري القاضي عياض</b><small>موسم الأبطال · ٢٠٢٦</small></span></a>
      <button className="mobile-menu" onClick={()=>setMobileNav(!mobileNav)} aria-label="القائمة"><Menu/></button>
      <nav className={mobileNav?'nav-open':''}>
        <a href="#home" onClick={()=>setMobileNav(false)}>الرئيسية</a><a href="#tournament" onClick={()=>setMobileNav(false)}>البطولة</a><a href="#teams" onClick={()=>setMobileNav(false)}>الفرق</a><a href="#player-search" onClick={()=>setMobileNav(false)}>ابحث عن لاعب</a><a href="#scorers" onClick={()=>setMobileNav(false)}>الهدافون</a>
        <button className="admin-link" onClick={()=>setAdminOpen(true)}><Shield size={15}/> لوحة المدير</button>
      </nav>
    </header>

    <main className={maintenance.enabled?'maintenance-hidden':''}>
      <section className="hero" id="home">
        <div className="hero-grid"/>
        <motion.div className="hero-copy" initial={{opacity:0,y:24}} animate={{opacity:1,y:0}} transition={{duration:.8}}>
          <div className="eyebrow"><span className="live-dot"/> الموسم الرياضي ٢٠٢٦ <span className="eyebrow-line"/></div>
          <h1>هنا تُكتب<br/><em>حكاية الأبطال</em></h1>
          <p>اثنا عشر فريقاً، طريق واحد نحو المجد.<br/>تابع منافسات دوري القاضي عياض لحظة بلحظة.</p>
          <div className="hero-actions"><a className="button button-gold" href="#tournament">اكتشف البطولة <ArrowLeft size={17}/></a><a className="text-link" href="#teams">تعرّف على الفرق <ArrowDown size={15}/></a></div>
          <div className="hero-footnote"><span className="footnote-star">✦</span> روح الفريق · شغف المنافسة · مجدٌ يُصنع</div>
        </motion.div>
        <motion.div className="hero-art" initial={{opacity:0,scale:.92}} animate={{opacity:1,scale:1}} transition={{duration:1,delay:.15}}>
          <div className="orbit orbit-one"/><div className="orbit orbit-two"/>
          <div className="hero-emblem"><div className="emblem-inner"><div className="emblem-stars">✦　✧　✦</div><Crown size={35} strokeWidth={1.2}/><div className="emblem-ball">⚽</div><div className="emblem-arabic">دوري<br/>القاضي عياض</div><div className="emblem-year">AL QADI IYAD · LEAGUE</div></div></div>
          <span className="sparkle s-one">✦</span><span className="sparkle s-two">✧</span><span className="sparkle s-three">✦</span>
        </motion.div>
        <div className="hero-bottom"><span>01 / موسم البطولة</span><span className="scroll-cue">مرّر لاكتشاف المزيد <ArrowDown size={14}/></span></div>
      </section>

      {error && <div className="notice"><span>{error}</span><button onClick={refresh}>إعادة المحاولة</button></div>}
      <section className="stat-strip" aria-label="إحصائيات البطولة">
        <div><span className="stat-icon"><Users/></span><b>{teams.length || 12}</b><small>فريقاً يتنافسون</small></div><div><span className="stat-icon"><Shield/></span><b>{stats.players ?? '—'}</b><small>لاعباً في البطولة</small></div><div><span className="stat-icon"><CalendarDays/></span><b>19</b><small>مباراة حتى النهائي</small></div><div><span className="stat-icon"><Trophy/></span><b>{completed}</b><small>مباراة حُسمت</small></div>
      </section>

      <section className="section tournament-section" id="tournament">
        <div className="section-heading"><div><span className="section-kicker">الطريق إلى الكأس</span><h2>خارطة <em>البطولة</em></h2></div><span className="rounds-note">٤ أدوار · ١٩ مباراة</span></div>
        <div className="round-track"><span className="track-fill"/></div>
        <div className="round-labels">{rounds.map(([key,label],i)=><div key={key} className={i===0?'active':''}><span className="round-number">0{i+1}</span><b>{label}</b><small>{['٦ مواجهات · ذهاب وإياب (١٢ مباراة)','٤ مباريات · بينها فريقان تختارهما','مباراتان نحو الحلم','المباراة الكبرى'][i]}</small></div>)}</div>
        <div className="bracket-wrap"><div className="bracket-grid">
          {rounds.map(([key,label],roundIndex)=>{
            const count=[6,4,2,1][roundIndex];
            return <div className="bracket-column" key={key}><div className="bracket-title">{label}<span>{key==='Preliminary'?'ذهاب وإياب · مجموع المباراتين':'مباراة واحدة · خروج المغلوب'}</span></div>{Array.from({length:count},(_,i)=>{
              const games=matches.filter(m=>m.round===key && (m.bracketSlot===i+1 || (!m.bracketSlot && i===0))).sort((a,b)=>(a.legType==='1st Leg'?-1:0)-(b.legType==='1st Leg'?-1:0));
              return <div className={`match-card ${roundIndex===3?'final-card':''}`} key={i}>
                {games.length ? games.map(game=><button className="match-card-button" key={game._id} onClick={()=>setSelectedMatch(game)} aria-label={`عرض تفاصيل ${game.legType==='1st Leg'?'مباراة الذهاب':game.legType==='2nd Leg'?'مباراة الإياب':'المباراة'}`}><div className="match-team"><Crest team={game.team1Id}/><span>{game.team1Id?.name || (key==='Quarter'?'الفائز من التمهيدي':'المتأهل التالي')}</span><b>{game.team1Score ?? '–'}</b></div><div className="match-team"><Crest team={game.team2Id}/><span>{game.team2Id?.name || (key==='Quarter'?'الفريق المتأهل مباشرة':'المتأهل التالي')}</span><b>{game.team2Score ?? '–'}</b></div><div className="match-meta">{key==='Preliminary'?`${game.legType==='1st Leg'?'ذهاب':game.legType==='2nd Leg'?'إياب':'مباراة'} · `:''}{game.status==='completed'?'انتهت المباراة':game.matchDate?new Date(game.matchDate).toLocaleDateString('ar-MA'):'بانتظار موعد المباراة'} · التفاصيل</div></button>):<><div className="match-team"><span className="slot-badge">{roundIndex===0?`المواجهة ${i+1}`:'الفائز من الدور السابق'}</span><b>—</b></div><div className="match-team"><span className="slot-badge">{roundIndex===0?'بانتظار القرعة':'المتأهل التالي'}</span><b>—</b></div><div className="match-meta">{roundIndex===0?'ذهاب وإياب · تُحدّد لاحقاً':'تُحدّد لاحقاً'}</div></>}
              </div>;
              })}</div>;
          })}
        </div></div>
      </section>

      <section className="featured-match schedule-section">
        <div className="featured-label"><span className="live-dot"/> جدول المباريات القادمة</div>
        {scheduleGroups.length ? <div className="schedule-groups">{scheduleGroups.map(([date,games])=><div className="schedule-day" key={date}><h3>{date==='unscheduled'?'الموعد قريباً':new Date(`${date}T12:00:00`).toLocaleDateString('ar-MA',{weekday:'long',day:'numeric',month:'long'})}<span>{games.length} مباريات</span></h3><div className="schedule-games">{games.map(game=><button className="schedule-game" key={game._id} onClick={()=>setSelectedMatch(game)}><span className="schedule-team"><Crest team={game.team1Id}/><b>{game.team1Id.name}</b></span><span className="schedule-vs"><small>{rounds.find(r=>r[0]===game.round)?.[1]||'مباراة'}</small><strong>VS</strong><small>{game.matchDate?new Date(game.matchDate).toLocaleTimeString('ar-MA',{hour:'2-digit',minute:'2-digit'}):'الوقت غير محدد'}</small></span><span className="schedule-team"><Crest team={game.team2Id}/><b>{game.team2Id.name}</b></span></button>)}</div></div>)}</div> : <div className="no-match"><span>لم تُضف مباراة بعد</span><small>سيظهر جدول المباريات هنا بعد إضافتها من لوحة المدير.</small></div>}
      </section>

      <section className="section teams-section" id="teams">
        <div className="section-heading"><div><span className="section-kicker">فرسان الميدان</span><h2>الفرق <em>المشاركة</em></h2></div><span className="rounds-note">{teams.length || 12} فريقاً · {teams.reduce((sum,t)=>sum+(t.players?.length||0),0) || 115} لاعباً</span></div>
        <div className="player-search" id="player-search"><div><span className="section-kicker">ملفك بين نجوم البطولة</span><h3>ابحث عن <em>اسمك</em></h3><p>اكتب اسمك لعرض فريقك ومشاركاتك وأهدافك.</p></div><div className="player-search-box"><input type="search" value={playerQuery} onChange={e=>setPlayerQuery(e.target.value)} placeholder="اكتب اسم اللاعب…" aria-label="ابحث عن لاعب" autoComplete="off"/><span className="player-search-icon"><Users size={17}/></span>{playerQuery.trim().length>=2&&<div className="player-search-results" role="listbox" aria-label="نتائج البحث">{matchingPlayers.length?matchingPlayers.map(player=><button type="button" role="option" key={player._id} onClick={()=>setSelectedPlayer(player)}><span className="search-result-avatar">{player.name.slice(0,1)}</span><span><b>{player.name}</b><small>{player.teamName}</small></span><span className="search-result-appearances">{player.appearances||0} مشاركة</span></button>):<p>ما لقيناش هاد الاسم. جرّب تكتب الاسم بطريقة أخرى.</p>}</div>}</div></div>
        {loading ? <div className="loading-row">نستعد لانطلاق الموسم…</div> : <div className="teams-grid">{teams.map((team,index)=><motion.button key={team._id} className="team-card" onClick={()=>setSelected(team)} initial={{opacity:0,y:18}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:.2}} transition={{duration:.45,delay:(index%4)*.06}} whileHover={{y:-6}}>
          <span className="team-rank">{String(index+1).padStart(2,'0')}</span><Crest team={team}/><span className="team-name">{team.name}</span><span className="team-players">{team.players?.length || 0} لاعباً</span><span className="team-open"><ArrowUpLeft size={15}/></span>
        </motion.button>)}</div>}
      </section>

      <section className="scorers-band" id="scorers"><div className="scorers-copy"><span className="section-kicker">نجوم الموسم</span><h2>كل هدفٍ يقربنا<br/>من <em>المجد</em></h2><p>الأرقام تُحدّث مع كل صافرة. تابع تألق هدافي دوري القاضي عياض.</p></div><div className="scorers-list">{stats.topScorers?.length ? stats.topScorers.slice(0,4).map((p,i)=><div className="scorer-row" key={p._id}><span className="scorer-rank">0{i+1}</span><span className="scorer-avatar">{p.name?.slice(0,1)}</span><span className="scorer-info"><b>{p.name}</b><small>{p.teamId?.name}</small></span><strong>{p.goals}<small> هدف</small></strong></div>) : <div className="empty-scorers"><Sparkles size={18}/><span>سيظهر الهدافون هنا مع انطلاق المباريات</span></div>}</div></section>

      <section className="quote-section"><span className="quote-mark">“</span><p>المجد لا يُمنح…<br/><em>المجد يُنتزع في الميدان.</em></p><span className="quote-rule"/><small>دوري القاضي عياض · موسم ٢٠٢٦</small></section>
    </main>

    <footer className={`footer ${maintenance.enabled?'maintenance-hidden':''}`}><a className="brand" href="#home"><span className="brand-mark"><Trophy size={18}/></span><span><b>دوري القاضي عياض</b><small>شغف يجمعنا</small></span></a><span className="footer-copy">© ٢٠٢٦ دوري القاضي عياض · جميع الحقوق محفوظة</span><button className="footer-admin" onClick={()=>setAdminOpen(true)}>دخول المدير <ArrowLeft size={14}/></button></footer>

    <AnimatePresence>{selected && <motion.div className="modal-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onClick={()=>setSelected(null)}><motion.div className="team-modal" initial={{opacity:0,y:25,scale:.97}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:15}} onClick={e=>e.stopPropagation()}><button className="close-button" onClick={()=>setSelected(null)}><X/></button><Crest team={selected} large/><span className="section-kicker">قائمة الفريق</span><h2>{selected.name}</h2><p className="modal-subtitle">{selected.players?.length || 0} لاعباً · دوري القاضي عياض</p><div className="player-list">{selected.players?.map((player,i)=><button key={player._id} className="player-row player-profile-trigger" onClick={()=>setSelectedPlayer({...player,teamName:selected.name})}><span>{String(i+1).padStart(2,'0')}</span><b>{player.name}</b><span className="player-stats">⚽ {player.goals||0}　 🟨 {player.yellowCards||0}</span></button>)}</div></motion.div></motion.div>}</AnimatePresence>
    <AnimatePresence>{selectedPlayer&&<PlayerProfile player={selectedPlayer} onClose={()=>setSelectedPlayer(null)}/>}</AnimatePresence>
    <AnimatePresence>{selectedMatch&&<MatchProfile match={selectedMatch} onClose={()=>setSelectedMatch(null)}/>}</AnimatePresence>
    <AnimatePresence>{adminOpen && <AdminModal initialAuthMode={passwordResetOpen?'reset':'login'} teams={teams} matches={matches} maintenance={maintenance} onMaintenanceChange={setMaintenance} onClose={()=>setAdminOpen(false)} onRefresh={refresh}/>}</AnimatePresence>
  </div>;
}

function PlayerProfile({player,onClose}) {
  return <motion.div className="modal-backdrop profile-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onClick={onClose}><motion.section className="team-modal profile-modal" role="dialog" aria-modal="true" aria-label={`ملف اللاعب ${player.name}`} initial={{opacity:0,y:20}} animate={{opacity:1,y:0}} exit={{opacity:0,y:12}} onClick={e=>e.stopPropagation()}><button className="close-button" onClick={onClose} aria-label="إغلاق"><X/></button><span className="admin-mark"><Users/></span><span className="section-kicker">ملف اللاعب · {player.teamName}</span><h2>{player.name}</h2><div className="profile-stats"><div><b>{player.appearances||0}</b><small>مشاركة</small></div><div><b>{player.goals||0}</b><small>هدف</small></div><div><b>{player.minutesPlayed||0}</b><small>دقيقة لعب</small></div><div><b>{player.yellowCards||0}</b><small>بطاقة صفراء</small></div><div><b>{player.redCards||0}</b><small>بطاقة حمراء</small></div></div><p className="admin-hint">الأرقام تُحدّث من لوحة المدير.</p></motion.section></motion.div>;
}

function videoEmbed(url) {
  try {
    const parsed=new URL(url);
    if(parsed.hostname==='youtu.be')return `https://www.youtube-nocookie.com/embed/${parsed.pathname.slice(1)}`;
    if(['youtube.com','www.youtube.com','m.youtube.com'].includes(parsed.hostname)){const id=parsed.searchParams.get('v')||parsed.pathname.match(/\/embed\/([^/]+)/)?.[1];return id?`https://www.youtube-nocookie.com/embed/${id}`:''}
    if(parsed.hostname==='vimeo.com'||parsed.hostname==='www.vimeo.com'){const id=parsed.pathname.split('/').filter(Boolean)[0];return /^\d+$/.test(id||'')?`https://player.vimeo.com/video/${id}`:''}
  } catch {}
  return '';
}

function MatchProfile({match,onClose}) {
  const [goals,setGoals]=useState([]);
  const [goalsLoaded,setGoalsLoaded]=useState(false);
  useEffect(()=>{let active=true;selectRows('match_events',`select=id,event_type,created_at,player:players(name),team:teams(name)&match_id=eq.${match._id}&order=created_at.asc`).then(rows=>{if(active)setGoals(rows||[])}).catch(()=>{if(active)setGoals([])}).finally(()=>{if(active)setGoalsLoaded(true)});return()=>{active=false}},[match._id]);
  const embed=match.videoUrl?videoEmbed(match.videoUrl):'';
  const isUploadedVideo=Boolean(match.videoUrl&&!embed);
  return <motion.div className="modal-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onClick={onClose}><motion.section className="team-modal match-profile" role="dialog" aria-modal="true" aria-label="ملف المباراة" initial={{opacity:0,y:20}} animate={{opacity:1,y:0}} exit={{opacity:0,y:12}} onClick={e=>e.stopPropagation()}><button className="close-button" onClick={onClose} aria-label="إغلاق"><X/></button><span className="section-kicker">ملف المباراة · {rounds.find(r=>r[0]===match.round)?.[1]}{matchLegLabel(match)?` · ${matchLegLabel(match)}`:''}</span><h2>{match.team1Id?.name||'الفريق الأول'} <span>×</span> {match.team2Id?.name||'الفريق الثاني'}</h2><div className="match-profile-score">{match.team1Score??'—'} <span>:</span> {match.team2Score??'—'}</div><p className="modal-subtitle">{match.matchDate?new Date(match.matchDate).toLocaleDateString('ar-MA',{weekday:'long',day:'numeric',month:'long',year:'numeric'}):'لم يُحدد تاريخ المباراة'}{match.venue?` · ${match.venue}`:''}{match.status==='completed'?' · انتهت المباراة':match.status==='live'?' · مباشرة':''}</p><div className="match-goals"><h3>أهداف المباراة</h3>{!goalsLoaded?<p>جارٍ تحميل الأهداف…</p>:goals.length?<ul>{goals.map((goal,index)=><li key={goal.id}><span className="goal-ball">⚽</span><b>{goal.player?.name||'لاعب'}</b><small>{goal.event_type==='own_goal'?'هدف عكسي · احتُسب للفريق المنافس':`لصالح ${goal.team?.name||'الفريق'}`}</small></li>)}</ul>:<p>لا توجد أهداف مسجلة لهذه المباراة.</p>}</div>{embed?<div className="match-video"><iframe src={embed} title="فيديو المباراة" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/></div>:isUploadedVideo?<div className="match-video"><video src={match.videoUrl} controls preload="metadata" playsInline aria-label="فيديو المباراة بعد نهايتها">تعذر تشغيل هذا الفيديو في المتصفح.</video></div>:null}</motion.section></motion.div>;
}

function MatchMediaAdmin({matches,onRefresh}) {
  const [id,setId]=useState('');
  const [info,setInfo]=useState({videoUrl:'',venue:'',matchDate:''});
  const [videoFile,setVideoFile]=useState(null);
  const [note,setNote]=useState('');
  const [busy,setBusy]=useState(false);
  function choose(value){setId(value);setVideoFile(null);const m=matches.find(x=>x._id===value);setInfo({videoUrl:m?.videoUrl||'',venue:m?.venue||'',matchDate:m?.matchDate?new Date(m.matchDate).toISOString().slice(0,16):''});setNote('')}
  async function save(){if(!id){setNote('اختر المباراة أولاً.');return}setBusy(true);try{await updateRows('matches',`id=eq.${id}`,{video_url:info.videoUrl||null,venue:info.venue||null,match_date:info.matchDate?new Date(info.matchDate).toISOString():null});setNote('تم حفظ تفاصيل المباراة.');await onRefresh()}catch(err){setNote(err.message)}finally{setBusy(false)}}
  async function uploadVideo(){if(!id||!videoFile){setNote('اختر المباراة وملف الفيديو أولاً.');return}setBusy(true);setNote('جارٍ رفع الفيديو…');try{const videoUrl=await uploadMatchVideo(videoFile,id);await updateRows('matches',`id=eq.${id}`,{video_url:videoUrl});setInfo(current=>({...current,videoUrl}));setVideoFile(null);setNote('تم رفع الفيديو وربطه بملف المباراة.');await onRefresh()}catch(err){setNote(err.message)}finally{setBusy(false)}}
  if(!matches.length)return <p className="admin-hint">أضف المباريات أولاً، ثم سجّل تاريخها وفيديوها الاختياري هنا.</p>;
  return <div className="match-media-admin"><div className="manage-divider"><span>ملف المباراة والفيديو الاختياري</span></div><label>المباراة<select value={id} onChange={e=>choose(e.target.value)}><option value="">اختر مباراة</option>{matches.map(m=><option value={m._id} key={m._id}>{m.team1Id?.name||'؟'} × {m.team2Id?.name||'؟'} · {rounds.find(r=>r[0]===m.round)?.[1]}{matchLegLabel(m)?` · ${matchLegLabel(m)}`:``}</option>)}</select></label><div className="score-inputs"><label>تاريخ ووقت المباراة<input type="datetime-local" value={info.matchDate} onChange={e=>setInfo({...info,matchDate:e.target.value})}/></label><label>الملعب<input value={info.venue} onChange={e=>setInfo({...info,venue:e.target.value})} placeholder="اسم الملعب"/></label></div><label>فيديو المباراة (اختياري · MP4 أو WebM أو MOV، حتى 50 ميغابايت)<input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={e=>setVideoFile(e.target.files?.[0]||null)}/></label>{info.videoUrl&&<p className="admin-hint">يوجد فيديو لهذه المباراة. اختيار فيديو جديد يستبدله.</p>}<button type="button" className="button button-gold full-button" onClick={uploadVideo} disabled={busy||!id||!videoFile}>{busy?'جارٍ الرفع…':'رفع فيديو المباراة (اختياري)'}</button><button type="button" className="button button-gold full-button" onClick={save} disabled={busy||!id}>حفظ تاريخ المباراة والملعب</button>{note&&<div className="form-message">{note}</div>}</div>;
}

function GoalScoringAdmin({matches,teams,onRefresh}) {
  const [matchId,setMatchId]=useState('');
  const [query,setQuery]=useState('');
  const [player,setPlayer]=useState(null);
  const [eventType,setEventType]=useState('goal');
  const [note,setNote]=useState('');
  const [busy,setBusy]=useState(false);
  const match=matches.find(item=>item._id===matchId);
  const availablePlayers=match?teams.filter(team=>[match.team1Id?._id,match.team2Id?._id].includes(team._id)).flatMap(team=>team.players.map(p=>({...p,teamName:team.name}))).filter(p=>p.name.toLocaleLowerCase('ar').includes(query.trim().toLocaleLowerCase('ar'))).slice(0,8):[];
  async function recordGoal(e){e.preventDefault();if(!match||!player)return;setBusy(true);setNote('');try{await callRpc('record_match_goal',{p_match_id:match._id,p_player_id:player._id,p_event_type:eventType});setNote(eventType==='own_goal'?`تم تسجيل الهدف العكسي للاعب ${player.name} واحتسابه للفريق المنافس.`:`تم تسجيل هدف ${player.name} وتحديث نتيجة ${match.team1Id.name} × ${match.team2Id.name}.`);setPlayer(null);setQuery('');setEventType('goal');await onRefresh()}catch(err){setNote(err.message)}finally{setBusy(false)}}
  if(!matches.length)return <p className="admin-hint">أضف مباراة أولاً، ثم سجّل أهدافها من هنا.</p>;
  return <form className="goal-admin" onSubmit={recordGoal}><div className="manage-divider"><span>تسجيل هدف في المباراة</span></div><label>المباراة<select value={matchId} onChange={e=>{setMatchId(e.target.value);setPlayer(null);setQuery('');setNote('')}} required><option value="">اختر المباراة</option>{matches.filter(m=>m.team1Id&&m.team2Id).map(m=><option key={m._id} value={m._id}>{m.team1Id.name} × {m.team2Id.name} · {rounds.find(r=>r[0]===m.round)?.[1]}{matchLegLabel(m)?` · ${matchLegLabel(m)}`:``}</option>)}</select></label>{match&&<><div className="score-inputs"><label>نوع الهدف<select value={eventType} onChange={e=>setEventType(e.target.value)}><option value="goal">هدف عادي</option><option value="own_goal">هدف عكسي (على اللاعب)</option></select></label><p className="admin-hint goal-type-hint">الهدف العكسي يُضاف لنتيجة الفريق المنافس ولا يدخل في رصيد اللاعب.</p></div><label>ابحث عن مسجل الهدف<input type="search" value={query} onChange={e=>{setQuery(e.target.value);setPlayer(null)}} placeholder="اكتب اسم اللاعب للبحث" autoComplete="off" required={!player}/></label>{query&&!player&&<div className="goal-search-results">{availablePlayers.length?availablePlayers.map(p=><button type="button" key={p._id} onClick={()=>{setPlayer(p);setQuery(p.name)}}><b>{p.name}</b><small>{p.teamName}</small></button>):<p>لا يوجد لاعب بهذا الاسم في الفريقين.</p>}</div>}{player&&<div className="goal-player-selected"><span>مسجل الهدف</span><b>{player.name}</b><small>{player.teamName}</small><button type="button" onClick={()=>{setPlayer(null);setQuery('')}}>تغيير</button></div>}<button className="button button-gold full-button" disabled={!player||busy}>{busy?'جارٍ تسجيل الهدف…':eventType==='own_goal'?'تسجيل الهدف العكسي':'تسجيل الهدف وتحديث النتيجة'} <ArrowLeft size={16}/></button></>}{note&&<div className="form-message">{note}</div>}</form>;
}

function AdminManagement({teams,onRefresh}) {
  const [teamId,setTeamId]=useState(teams[0]?._id||'');
  const team=teams.find(t=>t._id===teamId);
  const [teamForm,setTeamForm]=useState({name:'',logoUrl:''});
  const [playerForm,setPlayerForm]=useState({name:'',goals:0,appearances:0,minutesPlayed:0,yellowCards:0,redCards:0});
  const [editPlayer,setEditPlayer]=useState('');
  const [note,setNote]=useState('');
  async function saveTeam(e){e.preventDefault();setNote('');try{const values={name:team?teamForm.name||team.name:teamForm.name,logo_url:teamForm.logoUrl||team?.logo_url||null};if(team)await updateRows('teams',`id=eq.${team._id}`,values);else{const created=await insertRow('teams',{...values,slug:`team-${Date.now()}`});setTeamId(created[0]?.id||'')}setNote('تم حفظ بيانات الفريق.');await onRefresh()}catch(err){setNote(err.message)}}
  async function addPlayer(e){e.preventDefault();setNote('');try{await insertRow('players',{name:playerForm.name,team_id:teamId,goals:Number(playerForm.goals),appearances:Number(playerForm.appearances),minutes_played:Number(playerForm.minutesPlayed),yellow_cards:Number(playerForm.yellowCards),red_cards:Number(playerForm.redCards)});setPlayerForm({name:'',goals:0,appearances:0,minutesPlayed:0,yellowCards:0,redCards:0});setNote('تمت إضافة اللاعب.');await onRefresh()}catch(err){setNote(err.message)}}
  async function savePlayer(e){e.preventDefault();setNote('');try{await updateRows('players',`id=eq.${editPlayer}`,{name:playerForm.name,goals:Number(playerForm.goals),appearances:Number(playerForm.appearances),minutes_played:Number(playerForm.minutesPlayed),yellow_cards:Number(playerForm.yellowCards),red_cards:Number(playerForm.redCards)});setEditPlayer('');setNote('تم تحديث اللاعب وإحصاءاته.');await onRefresh()}catch(err){setNote(err.message)}}
  async function deletePlayer(id){try{await deleteRows('players',`id=eq.${id}`);setNote('تم حذف اللاعب.');await onRefresh()}catch(err){setNote(err.message)}}
  async function deleteTeam(){if(!team||!window.confirm(`حذف ${team.name} وجميع لاعبيه؟`))return;try{await deleteRows('teams',`id=eq.${team._id}`);setTeamId(teams.find(t=>t._id!==team._id)?._id||'');setNote('تم حذف الفريق.');await onRefresh()}catch(err){setNote(err.message)}}
  function beginEdit(p){setEditPlayer(p._id);setPlayerForm({name:p.name,goals:p.goals||0,appearances:p.appearances||0,minutesPlayed:p.minutesPlayed||0,yellowCards:p.yellowCards||0,redCards:p.redCards||0})}
  return <div className="manage-panel"><label>الفريق<select value={teamId} onChange={e=>{setTeamId(e.target.value);setTeamForm({name:'',logoUrl:''});setEditPlayer('')}}><option value="">إنشاء فريق جديد</option>{teams.map(t=><option key={t._id} value={t._id}>{t.name}</option>)}</select></label>
    <form onSubmit={saveTeam}><div className="score-inputs"><label>اسم الفريق<input value={team?teamForm.name||team.name:teamForm.name} onChange={e=>setTeamForm({...teamForm,name:e.target.value})} required/></label><label>رابط الشعار<input value={team?teamForm.logoUrl||team.logoUrl:teamForm.logoUrl} onChange={e=>setTeamForm({...teamForm,logoUrl:e.target.value})} placeholder="/logos/team.jpeg"/></label></div><button className="button button-gold full-button">{team?'حفظ بيانات الفريق':'إضافة الفريق'}</button>{team&&<button type="button" className="delete-link" onClick={deleteTeam}>حذف الفريق وجميع لاعبيه</button>}</form>
    {team&&<><div className="manage-divider"><span>قائمة اللاعبين · {team.players?.length||0}</span></div><form onSubmit={editPlayer?savePlayer:addPlayer}><label>{editPlayer?'تعديل اللاعب':'اسم اللاعب'}<input value={playerForm.name} onChange={e=>setPlayerForm({...playerForm,name:e.target.value})} required placeholder="اكتب الاسم الكامل"/></label><div className="score-inputs">{[['goals','الأهداف'],['appearances','المشاركات'],['minutesPlayed','الدقائق'],['yellowCards','الصفراء'],['redCards','الحمراء']].map(([key,label])=><label key={key}>{label}<input type="number" min="0" value={playerForm[key]} onChange={e=>setPlayerForm({...playerForm,[key]:Number(e.target.value)})}/></label>)}</div><button className="button button-gold full-button">{editPlayer?'حفظ التعديلات':'إضافة لاعب'}</button>{editPlayer&&<button type="button" className="logout-link" onClick={()=>{setEditPlayer('');setPlayerForm({name:'',goals:0,appearances:0,minutesPlayed:0,yellowCards:0,redCards:0})}}>إلغاء التعديل</button>}</form><div className="manage-player-list">{team.players?.map(p=><div className="manage-player" key={p._id}><span>{p.name}<small>⚽ {p.goals||0} · مشاركات {p.appearances||0} · {p.minutesPlayed||0} د</small></span><button onClick={()=>beginEdit(p)}>تعديل</button><button onClick={()=>deletePlayer(p._id)}>حذف</button></div>)}</div></>}
    {note&&<div className="form-message">{note}</div>}
  </div>;
}

function AdminModal({teams,matches,maintenance,onMaintenanceChange,onClose,onRefresh,initialAuthMode='login'}) {
  const [loggedIn,setLoggedIn]=useState(false);
  const [form,setForm]=useState({email:'',password:'',error:'',busy:false});
  const [authMode,setAuthMode]=useState(initialAuthMode);
  const [authMessage,setAuthMessage]=useState('');
  const [tab,setTab]=useState('score');
  const [matchId,setMatchId]=useState('');
  const [score,setScore]=useState({team1Score:'',team2Score:'',team1Penalties:'',team2Penalties:''});
  const [newMatch,setNewMatch]=useState({round:'Preliminary',legType:'Single Match',team1Id:'',team2Id:'',tieId:'tie-1',bracketSlot:1,matchDate:''});
  const [message,setMessage]=useState('');
  const [maintenanceForm,setMaintenanceForm]=useState(maintenance);
  const [maintenanceDuration,setMaintenanceDuration]=useState(10);
  const [holdProgress,setHoldProgress]=useState(0);
  const holdTimer=useRef(null),holdStarted=useRef(0),progressTimer=useRef(null);
  useEffect(()=>{hasAdminSession().then(setLoggedIn)},[]);
  useEffect(()=>{setMaintenanceForm(maintenance)},[maintenance]);
  async function login(e){e.preventDefault();setForm({...form,busy:true,error:''});try{await signInAdmin(form.email,form.password);setLoggedIn(true)}catch(err){setForm({...form,busy:false,error:err.message})}}
  async function recoverPassword(e){e.preventDefault();setForm({...form,busy:true,error:''});setAuthMessage('');try{await requestPasswordRecovery(form.email);setAuthMessage('إذا كان البريد مسجلاً، ستصلك رسالة فيها رابط تعيين كلمة مرور جديدة.');setForm({...form,busy:false})}catch(err){setForm({...form,busy:false,error:err.message})}}
  async function saveNewPassword(e){e.preventDefault();setForm({...form,busy:true,error:''});if(form.password.length<8){setForm({...form,busy:false,error:'اجعل كلمة المرور 8 أحرف على الأقل.'});return}try{await updatePassword(form.password);setAuthMode('login');setForm({...form,password:'',busy:false,error:''});setAuthMessage('تم تغيير كلمة المرور. سجّل الدخول بها الآن.')}catch(err){setForm({...form,busy:false,error:err.message})}}
  async function saveScore(e){
    e.preventDefault();setMessage('');
    try {
      const current=matches.find(match=>match._id===matchId);if(!current)throw new Error('اختر مباراة صالحة.');
      const body=Object.fromEntries(Object.entries(score).map(([key,value])=>[key,value===''?null:Number(value)]));
      const id1=current.team1Id?._id,id2=current.team2Id?._id;if(!id1||!id2)throw new Error('حدّد الفريقين قبل تسجيل النتيجة.');
      let winnerId=null;
      if(current.round==='Preliminary'){
        if(!current.tieId||!['1st Leg','2nd Leg'].includes(current.legType))throw new Error('هذه المواجهة ليست مسجلة بنظام الذهاب والإياب. أنشئ المواجهة من جديد بنظام الساقين.');
        const otherLeg=matches.find(match=>match.round==='Preliminary'&&match.tieId===current.tieId&&match._id!==current._id);
        if(!otherLeg)throw new Error('مباراة الذهاب أو الإياب المقابلة غير موجودة.');
        await updateRows('matches',`id=eq.${current._id}`,{team1_score:body.team1Score,team2_score:body.team2Score,team1_penalties:body.team1Penalties,team2_penalties:body.team2Penalties,winner_id:null,status:'completed'});
        const playedCurrent={...current,team1Score:body.team1Score,team2Score:body.team2Score,team1Penalties:body.team1Penalties,team2Penalties:body.team2Penalties,status:'completed'};
        if(otherLeg.team1Score===null||otherLeg.team2Score===null||otherLeg.status!=='completed'){
          setMessage(`تم حفظ نتيجة ${current.legType==='1st Leg'?'الذهاب':'الإياب'}؛ لا يتأهل أحد حتى تُسجل نتيجة المباراتين.`);await onRefresh();return;
        }
        const first=current.legType==='1st Leg'?playedCurrent:otherLeg;
        const second=current.legType==='2nd Leg'?playedCurrent:otherLeg;
        const firstTeam=first.team1Id._id,secondTeam=first.team2Id._id;
        const sumFor=(teamId)=>[first,second].reduce((sum,leg)=>sum+(leg.team1Id?._id===teamId?Number(leg.team1Score||0):leg.team2Id?._id===teamId?Number(leg.team2Score||0):0),0);
        const aggregate1=sumFor(firstTeam),aggregate2=sumFor(secondTeam);
        if(aggregate1===aggregate2){
          const pen1=second._id===current._id?body.team1Penalties:second.team1Penalties;
          const pen2=second._id===current._id?body.team2Penalties:second.team2Penalties;
          if(pen1===null||pen2===null||pen1===pen2){setMessage('المجموع متعادل؛ احفظ نتيجة ركلات الترجيح في مباراة الإياب لحسم المتأهل.');await onRefresh();return;}
          const secondTeam1=second.team1Id._id;winnerId=pen1>pen2?secondTeam1:second.team2Id._id;
        }else winnerId=aggregate1>aggregate2?firstTeam:secondTeam;
        const secondMatch=second._id===current._id?playedCurrent:second;
        await updateRows('matches',`id=eq.${secondMatch._id}`,{winner_id:winnerId});
      }else{
        if(body.team1Score>body.team2Score)winnerId=id1;
        else if(body.team2Score>body.team1Score)winnerId=id2;
        else {if(body.team1Penalties===null||body.team2Penalties===null||body.team1Penalties===body.team2Penalties)throw new Error('عند التعادل أدخل نتيجتي الترجيح ويجب ألا تتعادلا.');winnerId=body.team1Penalties>body.team2Penalties?id1:id2}
        await updateRows('matches',`id=eq.${matchId}`,{team1_score:body.team1Score,team2_score:body.team2Score,team1_penalties:body.team1Penalties,team2_penalties:body.team2Penalties,winner_id:winnerId,status:'completed'});
      }
      if(winnerId){
        const progression={Preliminary:{round:'Quarter',slot:Math.ceil(current.bracketSlot/2),field:current.bracketSlot%2?'team1_id':'team2_id'},Quarter:{round:'Semi',slot:Math.ceil(current.bracketSlot/2),field:current.bracketSlot%2?'team1_id':'team2_id'},Semi:{round:'Final',slot:1,field:current.bracketSlot===1?'team1_id':'team2_id'}}[current.round];
        const next=progression&&matches.find(match=>match.round===progression.round&&match.bracketSlot===progression.slot);
        if(next)await updateRows('matches',`id=eq.${next._id}`,{[progression.field]:winnerId});
        else if(progression)await insertRow('matches',{round:progression.round,leg_type:'Single Match',tie_id:null,team1_id:progression.field==='team1_id'?winnerId:null,team2_id:progression.field==='team2_id'?winnerId:null,bracket_slot:progression.slot});
      }
      setMessage(winnerId?'تم حسم المواجهة بمجموع مباراتي الذهاب والإياب وتحديث المتأهل.':'تم حفظ نتيجة المباراة.');await onRefresh();
    } catch(err){setMessage(err.message)}
  }
  async function createMatch(e){
    e.preventDefault();setMessage('');
    try{
      if(!newMatch.team1Id||!newMatch.team2Id)throw new Error('اختر الفريقين قبل إضافة المباراة.');
      if(newMatch.team1Id===newMatch.team2Id)throw new Error('اختر فريقين مختلفين.');
      if(newMatch.round==='Preliminary'){
        const slot=Number(newMatch.bracketSlot);
        const sameTeams=match=>match.round==='Preliminary'&&match.legType==='Single Match'&&[match.team1Id?._id,match.team2Id?._id].includes(newMatch.team1Id)&&[match.team1Id?._id,match.team2Id?._id].includes(newMatch.team2Id);
        const existingSingle=matches.find(sameTeams);
        if(matches.some(match=>match.round==='Preliminary'&&match.bracketSlot===slot&&match._id!==existingSingle?._id))throw new Error('رقم المواجهة مستخدم. اختر رقم مواجهة تمهيدية آخر.');
        const alreadyAssigned=new Set(matches.filter(match=>match.round==='Preliminary'&&match._id!==existingSingle?._id).flatMap(match=>[match.team1Id?._id,match.team2Id?._id]).filter(Boolean));
        if(alreadyAssigned.has(newMatch.team1Id)||alreadyAssigned.has(newMatch.team2Id))throw new Error('هذا الفريق مسجل بالفعل في مواجهة تمهيدية أخرى.');
        const tieId=existingSingle?.tieId||`preliminary-${slot}-${Date.now()}`;
        if(existingSingle){
          let priorQf=null,priorField='';
          if(existingSingle.winnerId?._id){
            const qfSlot=Math.ceil(slot/2),field=slot%2?'team1':'team2';
            priorQf=matches.find(match=>match.round==='Quarter'&&match.bracketSlot===qfSlot);priorField=field;
            if(priorQf?.[`${field}Id`]?._id===existingSingle.winnerId._id&&(priorQf.team1Score!==null||priorQf.team2Score!==null||priorQf.status==='completed'))throw new Error('سبق لعب ربع النهائي بعد هذه المواجهة. صحّح نتيجة ربع النهائي قبل تحويلها إلى ذهاب وإياب.');
          }
          await updateRows('matches',`id=eq.${existingSingle._id}`,{leg_type:'1st Leg',tie_id:tieId,winner_id:null});
          if(priorQf?.[`${priorField}Id`]?._id===existingSingle.winnerId?._id)await updateRows('matches',`id=eq.${priorQf._id}`,{[`${priorField}_id`]:null,winner_id:null,status:'scheduled'});
          await insertRow('matches',{round:'Preliminary',leg_type:'2nd Leg',tie_id:tieId,team1_id:newMatch.team2Id,team2_id:newMatch.team1Id,match_date:null,bracket_slot:slot});
          setMessage('حوّلت المواجهة القديمة إلى ذهاب وإياب، وأبقيت نتيجتها ضمن الذهاب. أضف الآن موعد الإياب.');
        }else{
          const rows=[{round:'Preliminary',leg_type:'1st Leg',tie_id:tieId,team1_id:newMatch.team1Id,team2_id:newMatch.team2Id,match_date:null,bracket_slot:slot},{round:'Preliminary',leg_type:'2nd Leg',tie_id:tieId,team1_id:newMatch.team2Id,team2_id:newMatch.team1Id,match_date:null,bracket_slot:slot}];
          await insertRow('matches',rows);setMessage('أُضيفت مباراتا الذهاب والإياب للمواجهة. حدّد تاريخ كل مباراة من تفاصيلها.');
        }
      }else{
        await insertRow('matches',{round:newMatch.round,leg_type:'Single Match',tie_id:null,team1_id:newMatch.team1Id,team2_id:newMatch.team2Id,match_date:newMatch.matchDate?new Date(newMatch.matchDate).toISOString():null,bracket_slot:Number(newMatch.bracketSlot)});
        setMessage('تمت إضافة المباراة إلى الشجرة والجدول.');
      }
      await onRefresh();
    }catch(err){setMessage(err.message)}
  }
  async function saveMaintenance(e){e.preventDefault();setMessage('');try{const text=maintenanceForm.message.trim()||'نعمل على تحديث الموقع، سنعود قريباً.';await updateRows('site_settings','id=eq.true',{maintenance_message:text,updated_at:new Date().toISOString()});setMaintenanceForm(current=>({...current,message:text}));onMaintenanceChange(current=>({...current,message:text}));setMessage('تم حفظ رسالة التوقف.')}catch(err){setMessage(`تعذر حفظ الإعدادات. شغّل تحديث قاعدة البيانات أولاً. ${err.message}`)}}
  function cancelMaintenanceHold(){clearTimeout(holdTimer.current);clearInterval(progressTimer.current);setHoldProgress(0)}
  function beginMaintenanceHold(){if(maintenance.enabled)return;cancelMaintenanceHold();holdStarted.current=Date.now();progressTimer.current=setInterval(()=>setHoldProgress(Math.min(100,(Date.now()-holdStarted.current)/200)),100);holdTimer.current=setTimeout(async()=>{clearInterval(progressTimer.current);setHoldProgress(100);setMessage('');const until=new Date(Date.now()+maintenanceDuration*60_000).toISOString(),text=maintenanceForm.message.trim()||'نعمل على تحديث الموقع، سنعود قريباً.';try{await updateRows('site_settings','id=eq.true',{maintenance_enabled:true,maintenance_until:until,maintenance_message:text,updated_at:new Date().toISOString()});const next={enabled:true,message:text,until};onMaintenanceChange(next);setMaintenanceForm(next);setMessage(`سيتوقف الموقع لمدة ${durationLabel(maintenanceDuration)}.`)}catch(err){setMessage(`تعذر إيقاف الموقع. شغّل تحديث قاعدة البيانات أولاً. ${err.message}`)}finally{clearTimeout(holdTimer.current);holdTimer.current=null;setHoldProgress(0)}},20_000)}
  async function resumeSite(){setMessage('');try{await updateRows('site_settings','id=eq.true',{maintenance_enabled:false,maintenance_until:null,updated_at:new Date().toISOString()});const next={...maintenanceForm,enabled:false,until:null};onMaintenanceChange(next);setMaintenanceForm(next);setMessage('عاد الموقع للعمل.')}catch(err){setMessage(err.message)}}
  return <motion.div className="modal-backdrop admin-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} onClick={onClose}><motion.div className="admin-modal" initial={{opacity:0,y:24}} animate={{opacity:1,y:0}} exit={{opacity:0,y:16}} onClick={e=>e.stopPropagation()}><button className="close-button" onClick={onClose}><X/></button>
    {!loggedIn ? <form className="login-form" onSubmit={authMode==='login'?login:authMode==='recover'?recoverPassword:saveNewPassword}><span className="admin-mark"><Shield/></span><span className="section-kicker">منطقة محمية</span><h2>{authMode==='login'?'دخول المدير':authMode==='recover'?'استعادة كلمة المرور':'تعيين كلمة مرور جديدة'}</h2><p>{authMode==='login'?'أدخل البريد وكلمة المرور اللذين أعددتهما في Supabase.':authMode==='recover'?'أدخل بريد المدير وسنرسل إليه رابط استعادة آمن.':'اكتب كلمة مرور جديدة (8 أحرف على الأقل).'}</p>{authMode!=='reset'&&<label>البريد الإلكتروني<input type="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} required autoComplete="username"/></label>}{authMode!=='recover'&&<label>كلمة المرور<input type="password" value={form.password} onChange={e=>setForm({...form,password:e.target.value})} required minLength={authMode==='reset'?8:1} autoComplete={authMode==='reset'?'new-password':'current-password'}/></label>}{form.error&&<div className="form-error">{form.error}</div>}{authMessage&&<div className="form-message">{authMessage}</div>}<button className="button button-gold full-button" disabled={form.busy}>{form.busy?'جارٍ الإرسال…':authMode==='login'?'دخول آمن':authMode==='recover'?'إرسال رابط الاستعادة':'حفظ كلمة المرور'} <ArrowLeft size={16}/></button>{authMode==='login'?<button type="button" className="logout-link" onClick={()=>{setAuthMode('recover');setForm({...form,error:''});setAuthMessage('')}}>نسيت كلمة المرور؟ استعدها بالبريد</button>:authMode==='recover'?<button type="button" className="logout-link" onClick={()=>{setAuthMode('login');setForm({...form,error:''});setAuthMessage('')}}>العودة إلى تسجيل الدخول</button>:null}</form>:
    <div className="admin-content"><span className="section-kicker">لوحة التحكم</span><h2>إدارة البطولة</h2><div className="admin-tabs"><button className={tab==='score'?'selected':''} onClick={()=>setTab('score')}>تحديث نتيجة</button><button className={tab==='goals'?'selected':''} onClick={()=>setTab('goals')}>تسجيل الأهداف</button><button className={tab==='create'?'selected':''} onClick={()=>setTab('create')}>إضافة مباراة</button><button className={tab==='manage'?'selected':''} onClick={()=>setTab('manage')}>الفرق واللاعبون</button><button className={tab==='settings'?'selected':''} onClick={()=>setTab('settings')}>إعدادات الموقع</button></div>{tab!=='settings'&&tab!=='goals'&&<MatchMediaAdmin matches={matches} onRefresh={onRefresh}/>}
    {tab==='settings'?<form onSubmit={saveMaintenance} className="settings-form"><div className={`maintenance-status ${maintenance.enabled?'is-paused':''}`}><Shield size={18}/><span><b>{maintenance.enabled?'الموقع متوقف مؤقتاً':'الموقع يعمل'}</b><small>{maintenance.enabled&&maintenance.until?`إعادة التشغيل تلقائياً: ${new Date(maintenance.until).toLocaleString('ar-MA')}`:'اختر المدة ثم اضغط مطولاً لإيقافه'}</small></span></div><label>مدة التوقف<select value={maintenanceDuration} onChange={e=>setMaintenanceDuration(Number(e.target.value))}><option value="1">دقيقة واحدة</option><option value="10">10 دقائق</option><option value="60">ساعة واحدة</option><option value="120">ساعتان</option></select></label><button type="button" className={`hold-maintenance ${holdProgress?'holding':''}`} disabled={maintenance.enabled} onPointerDown={beginMaintenanceHold} onPointerUp={cancelMaintenanceHold} onPointerLeave={cancelMaintenanceHold} onPointerCancel={cancelMaintenanceHold} onContextMenu={e=>e.preventDefault()}><span className="hold-progress" style={{width:`${holdProgress}%`}}/><span>{maintenance.enabled?'الموقع متوقف':holdProgress?'استمر بالضغط…':'اضغط باستمرار 20 ثانية لإيقاف الموقع'}</span></button>{maintenance.enabled&&<button type="button" className="button button-gold full-button" onClick={resumeSite}>إعادة تشغيل الموقع الآن</button>}<label>رسالة التوقف<textarea rows="3" value={maintenanceForm.message} onChange={e=>setMaintenanceForm({...maintenanceForm,message:e.target.value})} placeholder="نعمل على تحديث الموقع، سنعود قريباً."/></label><button className="button button-gold full-button">حفظ الرسالة</button></form>:tab==='goals'?<GoalScoringAdmin matches={matches} teams={teams} onRefresh={onRefresh}/>:tab==='manage'?<AdminManagement teams={teams} onRefresh={onRefresh}/>:tab==='score'?<form onSubmit={saveScore}><label>المباراة<select value={matchId} onChange={e=>{setMatchId(e.target.value);const m=matches.find(x=>x._id===e.target.value);if(m)setScore({team1Score:m.team1Score??'',team2Score:m.team2Score??'',team1Penalties:m.team1Penalties??'',team2Penalties:m.team2Penalties??''})}} required><option value="">اختر مباراة</option>{matches.map(m=><option key={m._id} value={m._id}>{m.team1Id?.name||'؟'} × {m.team2Id?.name||'؟'} · {rounds.find(r=>r[0]===m.round)?.[1]}{matchLegLabel(m)?` · ${matchLegLabel(m)}`:``}</option>)}</select></label><div className="score-inputs">{['team1Score','team2Score'].map((field,i)=><label key={field}>{i?'نتيجة الفريق الثاني':'نتيجة الفريق الأول'}<input type="number" min="0" value={score[field]} onChange={e=>setScore({...score,[field]:e.target.value})} required/></label>)}</div><div className="score-inputs">{['team1Penalties','team2Penalties'].map((field,i)=><label key={field}>{i?'ترجيح الفريق الثاني':'ترجيح الفريق الأول'}<input type="number" min="0" value={score[field]} onChange={e=>setScore({...score,[field]:e.target.value})}/></label>)}</div><p className="admin-hint">أدخل ركلات الترجيح إذا انتهت المباراة بالتعادل.</p><button className="button button-gold full-button">حفظ النتيجة <ArrowLeft size={16}/></button></form>:<form onSubmit={createMatch}>{newMatch.round==='Quarter'&&newMatch.bracketSlot===4&&<p className="admin-hint">المواجهة الرابعة في ربع النهائي للفريقين اللذين تختارهما أنت بعد نتائج الدور التمهيدي.</p>}<div className="score-inputs"><label>الدور<select value={newMatch.round} onChange={e=>setNewMatch({...newMatch,round:e.target.value,legType:'Single Match',tieId:`tie-${newMatch.bracketSlot}`})}>{rounds.map(r=><option key={r[0]} value={r[0]}>{r[1]}</option>)}</select></label><label>نوع المباراة <span className="admin-hint">المواجهات التمهيدية ذهاب وإياب؛ الأدوار التالية مباراة واحدة · خروج المغلوب</span></label></div><div className="score-inputs"><label>الفريق الأول<select required value={newMatch.team1Id} onChange={e=>setNewMatch({...newMatch,team1Id:e.target.value})}><option value="">اختر الفريق</option>{teams.map(t=><option value={t._id} key={t._id}>{t.name}</option>)}</select></label><label>الفريق الثاني<select required value={newMatch.team2Id} onChange={e=>setNewMatch({...newMatch,team2Id:e.target.value})}><option value="">اختر الفريق</option>{teams.map(t=><option value={t._id} key={t._id}>{t.name}</option>)}</select></label></div><div className="score-inputs"><label>رقم المواجهة<input type="number" min="1" max={newMatch.round==='Preliminary'?6:newMatch.round==='Quarter'?4:newMatch.round==='Semi'?2:1} value={newMatch.bracketSlot} onChange={e=>setNewMatch({...newMatch,bracketSlot:Number(e.target.value),tieId:`tie-${e.target.value}`})}/></label></div><p className="admin-hint">أضف 6 مواجهات تمهيدية؛ سيُنشئ النظام الذهاب والإياب تلقائياً مع عكس الفريقين في الإياب. سجّل نتيجة كل ساق، ثم تُحسم بطاقة التأهل بالمجموع، وبالترجيح عند التعادل. حدّد موعد كل ساق من تفاصيل المباراة. في ربع النهائي، اختر الفريقين للمواجهة الرابعة بنفسك.</p><button className="button button-gold full-button">إضافة إلى الشجرة والجدول <ArrowLeft size={16}/></button></form>}{message&&<div className="form-message">{message}</div>}<button className="logout-link" onClick={async()=>{await signOutAdmin();setLoggedIn(false)}}>تسجيل الخروج</button>
    </div>}</motion.div></motion.div>;
}

export default App;
