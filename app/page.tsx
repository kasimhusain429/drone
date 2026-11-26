import StageLoader from "@/components/experience/StageLoader";
import Briefing from "@/components/sections/Briefing";
import Contact from "@/components/sections/Contact";
import Coverage from "@/components/sections/Coverage";
import FlightChapters from "@/components/sections/FlightChapters";
import Footer from "@/components/sections/Footer";
import Missions from "@/components/sections/Missions";
import Operations from "@/components/sections/Operations";
import Boot from "@/components/ui/Boot";
import Cursor from "@/components/ui/Cursor";
import FlightController from "@/components/ui/FlightController";
import Hud from "@/components/ui/Hud";
import Nav from "@/components/ui/Nav";

export default function Home() {
  return (
    <>
      <StageLoader />
      <div className="grain" aria-hidden="true" />
      <FlightController />
      <Nav />
      <Hud />
      <main className="relative">
        <FlightChapters />
        <Missions />
        <Operations />
        <Coverage />
        <Briefing />
        <Contact />
      </main>
      <Footer />
      <Boot />
      <Cursor />
    </>
  );
}
