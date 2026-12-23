import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { ErrorState, Loading } from "./components/primitives";
import { useMeta } from "./lib/data";
import { useEditorial } from "./components/Editorial";
import WelcomeTour from "./components/WelcomeTour";
import Admin from "./pages/Admin";
import Account from "./pages/Account";
import TradeAnalyzer from "./pages/TradeAnalyzer";
import Home from "./pages/Home";
import CurrentSeason from "./pages/CurrentSeason";
import SeasonIndex from "./pages/SeasonIndex";
import Season from "./pages/Season";
import Week from "./pages/Week";
import Recaps from "./pages/Recaps";
import Recap from "./pages/Recap";
import WheelBeta from "./pages/WheelBeta";
import Records from "./pages/Records";
import Owners from "./pages/Owners";
import Owner from "./pages/Owner";
import HeadToHead from "./pages/HeadToHead";
import Drafts from "./pages/Drafts";
import Glossary from "./pages/Glossary";
import { Navigate } from "react-router-dom";
import NotFound from "./pages/NotFound";

// The Race to the Playoffs is big and animated, so it loads only when visited.
const PlayoffRace = lazy(() => import("./features/playoffRace/PlayoffRace"));
// Wrapped is animation-heavy and seasonal, so it also loads only when visited.
const Wrapped = lazy(() => import("./features/wrapped/WrappedPage"));
const Playoffs = lazy(() => import("./features/playoffs/PlayoffsPage"));

function AppEntrance(){
  const {ready,session,member}=useEditorial();
  if(!ready)return <Loading what="your account"/>;
  return <Navigate replace to={session&&member?(member.owner_id?`/owners/${member.owner_id}`:'/admin'):'/account?entry=1'}/>;
}
export default function App() {
  const meta = useMeta();

  if (meta.state === "loading") {
    return (
      <Layout meta={null}>
        <Loading what="the league" />
      </Layout>
    );
  }
  if (meta.state === "error") {
    return (
      <Layout meta={null}>
        <ErrorState error={meta.error} what="This league archive" />
      </Layout>
    );
  }

  return (
    <Layout meta={meta.data}>
      <WelcomeTour/>
      <Routes>
        <Route path="/admin" element={<Admin />} />
        <Route path="/account" element={<Account />} />
        <Route path="/" element={<AppEntrance />} />
        <Route path="/home" element={<Home meta={meta.data} />} />
        <Route path="/playoffs" element={<Suspense fallback={<Loading what="the bracket" />}><Playoffs meta={meta.data} /></Suspense>} />
        <Route path="/playoff-race" element={<Suspense fallback={<Loading what="the race" />}><PlayoffRace /></Suspense>} />
        <Route path="/wrapped/*" element={<Suspense fallback={<Loading what="Wrapped" />}><Wrapped /></Suspense>} />
        <Route path="/trade-analyzer" element={<TradeAnalyzer />} />
        <Route path="/season" element={<CurrentSeason meta={meta.data} />} />
        <Route path="/seasons" element={<SeasonIndex />} />
        <Route path="/seasons/:year" element={<Season />} />
        <Route path="/seasons/:year/weeks/:week" element={<Week />} />
        <Route path="/recaps" element={<Recaps />} />
        <Route path="/recaps/:slug" element={<Recap />} />
        <Route path="/wheel" element={<Navigate replace to="/fourteen" />} />
        <Route path="/fourteen" element={<WheelBeta />} />
        <Route path="/wheel-beta" element={<Navigate replace to="/fourteen" />} />
        <Route path="/records" element={<Records />} />
        <Route path="/owners" element={<Owners />} />
        <Route path="/owners/:ownerId" element={<Owner />} />
        <Route path="/head-to-head" element={<HeadToHead />} />
        <Route path="/drafts" element={<Drafts meta={meta.data} />} />
        <Route path="/glossary" element={<Glossary meta={meta.data} />} />
        <Route path="/methodology" element={<Navigate to="/glossary" replace />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Layout>
  );
}
