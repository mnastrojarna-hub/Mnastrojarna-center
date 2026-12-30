/** První import výpočetního vlákna: skutečný replicad do náhrady, kterou mají ostatní moduly webu (late-replicad.ts). */
import * as real from "replicad";
import { fill } from "./late-replicad";

fill(real);
