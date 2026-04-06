/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Dice5, 
  User, 
  Coins, 
  Building2, 
  History, 
  AlertCircle,
  Trophy,
  RefreshCw,
  Info,
  ArrowLeftRight
} from 'lucide-react';
import { BOARD_DATA, COLOR_MAP, CHANCE_CARDS, COMMUNITY_CHEST_CARDS } from './constants';
import { Property, Player, GameState, Card, TradeOffer } from './types';
import { TRANSLATIONS, PROPERTY_NAMES, CARD_TRANSLATIONS, Language } from './translations';

const INITIAL_PLAYERS: Player[] = [
  { id: 0, name: 'Player 1', money: 150000, position: 0, color: '#ef4444', properties: [], isBankrupt: false },
  { id: 1, name: 'Player 2', money: 150000, position: 0, color: '#3b82f6', properties: [], isBankrupt: false },
];

const shuffle = <T,>(array: T[]): T[] => {
  const newArray = [...array];
  for (let i = newArray.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [newArray[i], newArray[j]] = [newArray[j], newArray[i]];
  }
  return newArray;
};

export default function App() {
  const [gameState, setGameState] = useState<GameState>({
    players: INITIAL_PLAYERS,
    currentPlayerIndex: 0,
    properties: {},
    houses: {},
    dice: [1, 1],
    logs: ['Welcome to Algerian Monopoly!'],
    chanceCards: shuffle(CHANCE_CARDS),
    communityChestCards: shuffle(COMMUNITY_CHEST_CARDS),
    currentCard: null,
    language: 'en',
    currentTrade: null,
  });

  const t = (key: keyof typeof TRANSLATIONS['en']) => {
    return TRANSLATIONS[gameState.language][key] || key;
  };

  const getPropName = (id: string) => {
    return PROPERTY_NAMES[id]?.[gameState.language] || id;
  };

  const getCardDesc = (id: string) => {
    return CARD_TRANSLATIONS[id]?.[gameState.language] || id;
  };

  const [isRolling, setIsRolling] = useState(false);
  const [showPropertyModal, setShowPropertyModal] = useState<Property | null>(null);
  const [showTradeModal, setShowTradeModal] = useState<number | null>(null); // targetPlayerId
  const [tradeOffer, setTradeOffer] = useState({
    offeredMoney: 0,
    requestedMoney: 0,
    offeredPropertyIds: [] as string[],
    requestedPropertyIds: [] as string[]
  });
  const [winner, setWinner] = useState<Player | null>(null);

  // Reset trade offer when modal opens
  useEffect(() => {
    if (showTradeModal !== null) {
      setTradeOffer({
        offeredMoney: 0,
        requestedMoney: 0,
        offeredPropertyIds: [],
        requestedPropertyIds: []
      });
    }
  }, [showTradeModal]);
  const logEndRef = useRef<HTMLDivElement>(null);

  const checkFullSet = (property: Property, ownerId: string) => {
    const colorGroupProperties = BOARD_DATA.filter(p => p.colorGroup === property.colorGroup && p.type === 'property');
    return colorGroupProperties.every(p => gameState.properties[p.id] === ownerId);
  };

  const calculateRent = (property: Property, ownerId: string) => {
    if (property.type !== 'property') return property.rent;

    const numHouses = gameState.houses[property.id] || 0;
    const ownsFullSet = checkFullSet(property, ownerId);

    if (numHouses === 0 && ownsFullSet) {
      return property.rent * 2; // Double rent for full set
    } else if (numHouses > 0) {
      // Rent increases exponentially with houses (standard Monopoly math)
      return property.rent * (numHouses + 1) * 5;
    }

    return property.rent;
  };

  const scrollToBottom = () => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [gameState.logs]);

  const addLog = (message: string) => {
    setGameState(prev => ({
      ...prev,
      logs: [...prev.logs, message]
    }));
  };

  const nextTurn = useCallback(() => {
    setGameState(prev => {
      let nextIndex = (prev.currentPlayerIndex + 1) % prev.players.length;
      // Skip bankrupt players
      while (prev.players[nextIndex].isBankrupt) {
        nextIndex = (nextIndex + 1) % prev.players.length;
      }
      return { ...prev, currentPlayerIndex: nextIndex };
    });
  }, []);

  const handleRoll = async () => {
    if (isRolling || winner) return;

    setIsRolling(true);
    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = Math.floor(Math.random() * 6) + 1;
    const total = d1 + d2;
    const isDouble = d1 === d2;

    // Simulate rolling animation
    await new Promise(resolve => setTimeout(resolve, 1000));

    const currentPlayer = gameState.players[gameState.currentPlayerIndex];
    const newPosition = (currentPlayer.position + total) % 40;
    const passedGo = newPosition < currentPlayer.position;

    setGameState(prev => {
      const updatedPlayers = prev.players.map((p, idx) => {
        if (idx === prev.currentPlayerIndex) {
          return {
            ...p,
            position: newPosition,
            money: passedGo ? p.money + 20000 : p.money
          };
        }
        return p;
      });

      return {
        ...prev,
        dice: [d1, d2],
        players: updatedPlayers,
      };
    });

    if (passedGo) {
      addLog(`${currentPlayer.name} ${t('passedGo')}`);
    }

    setIsRolling(false);
    
    const property = BOARD_DATA[newPosition];
    processLanding(property, total, isDouble);
  };

  const initiateTrade = (offer: TradeOffer) => {
    setGameState(prev => ({
      ...prev,
      currentTrade: offer
    }));
    addLog(`${gameState.players[offer.fromPlayerId].name} ${t('tradeProposed')} ${gameState.players[offer.toPlayerId].name}`);
    setShowTradeModal(null);
  };

  const acceptTrade = () => {
    if (!gameState.currentTrade) return;
    const { fromPlayerId, toPlayerId, offeredMoney, requestedMoney, offeredPropertyIds, requestedPropertyIds } = gameState.currentTrade;

    setGameState(prev => {
      const updatedPlayers = prev.players.map(p => {
        if (p.id === fromPlayerId) {
          return {
            ...p,
            money: p.money - offeredMoney + requestedMoney,
            properties: [...p.properties.filter(id => !offeredPropertyIds.includes(id)), ...requestedPropertyIds]
          };
        }
        if (p.id === toPlayerId) {
          return {
            ...p,
            money: p.money - requestedMoney + offeredMoney,
            properties: [...p.properties.filter(id => !requestedPropertyIds.includes(id)), ...offeredPropertyIds]
          };
        }
        return p;
      });

      const updatedProperties = { ...prev.properties };
      offeredPropertyIds.forEach(id => { updatedProperties[id] = toPlayerId.toString(); });
      requestedPropertyIds.forEach(id => { updatedProperties[id] = fromPlayerId.toString(); });

      return {
        ...prev,
        players: updatedPlayers,
        properties: updatedProperties,
        currentTrade: null
      };
    });

    addLog(`${gameState.players[toPlayerId].name} ${t('tradeAccepted')}`);
  };

  const declineTrade = () => {
    if (!gameState.currentTrade) return;
    addLog(`${gameState.players[gameState.currentTrade.toPlayerId].name} ${t('tradeDeclined')}`);
    setGameState(prev => ({ ...prev, currentTrade: null }));
  };

  const drawCard = (type: 'Chance' | 'Community Chest') => {
    const currentPlayerIndex = gameState.currentPlayerIndex;
    const deck = type === 'Chance' ? gameState.chanceCards : gameState.communityChestCards;
    const drawn = deck[0];
    
    setGameState(prev => {
      const newDeck = [...deck.slice(1), drawn];
      let updatedPlayers = [...prev.players];
      const currentPlayer = updatedPlayers[currentPlayerIndex];
      
      let moneyChange = drawn.moneyEffect;
      
      // Handle "Every player gives you" logic
      const isMultiPlayerEffect = 
        drawn.description.toLowerCase().includes("every player gives you") || 
        drawn.description.toLowerCase().includes("collect 1000 da from every player");

      if (isMultiPlayerEffect) {
        let totalCollected = 0;
        updatedPlayers = updatedPlayers.map(p => {
          if (p.id !== currentPlayer.id && !p.isBankrupt) {
            const amount = 1000; // Updated amount
            totalCollected += amount;
            return { ...p, money: p.money - amount };
          }
          return p;
        });
        moneyChange = totalCollected;
      }

      // Update current player
      updatedPlayers = updatedPlayers.map(p => {
        if (p.id === currentPlayer.id) {
          let newMoney = p.money + moneyChange;
          let newPosition = p.position;
          
          if (drawn.moveToPosition !== -1) {
            if (drawn.moveToPosition === -3) {
              newPosition = (p.position - 3 + 40) % 40;
            } else {
              newPosition = drawn.moveToPosition;
            }
          }
          
          return { ...p, money: newMoney, position: newPosition };
        }
        return p;
      });

      return {
        ...prev,
        [type === 'Chance' ? 'chanceCards' : 'communityChestCards']: newDeck,
        players: updatedPlayers,
        currentCard: { card: drawn, type }
      };
    });

    addLog(`${gameState.players[currentPlayerIndex].name} ${t('drewCard')} ${type}: ${getCardDesc(drawn.id)}`);
  };

  const processLanding = (property: Property, roll: number, isDouble: boolean = false) => {
    const currentPlayer = gameState.players[gameState.currentPlayerIndex];
    const ownerId = gameState.properties[property.id];

    addLog(`${currentPlayer.name} ${t('rolled')} ${roll} ${t('landedOn')} ${getPropName(property.id)}`);

    const finishTurn = () => {
      if (isDouble && !gameState.players[gameState.currentPlayerIndex].isBankrupt) {
        addLog(`${currentPlayer.name} ${t('rolledDoubles')}`);
      } else {
        nextTurn();
      }
    };

    if (property.type === 'property' || property.type === 'railroad' || property.type === 'utility') {
      if (!ownerId) {
        setShowPropertyModal({ ...property, isDouble } as any); // Pass double info to modal
      } else if (ownerId !== currentPlayer.id.toString()) {
        // Pay rent
        const owner = gameState.players[parseInt(ownerId)];
        const rentAmount = calculateRent(property, ownerId);
        
        setGameState(prev => {
          const updatedPlayers = prev.players.map(p => {
            if (p.id === currentPlayer.id) return { ...p, money: p.money - rentAmount };
            if (p.id === owner.id) return { ...p, money: p.money + rentAmount };
            return p;
          });
          return { ...prev, players: updatedPlayers };
        });
        
        addLog(`${currentPlayer.name} ${t('paidRent')} ${rentAmount} DA ${t('to')} ${owner.name}`);
        checkBankruptcy(currentPlayer.id, currentPlayer.money - rentAmount);
        finishTurn();
      } else {
        addLog(`${currentPlayer.name} ${t('ownsProperty')}`);
        finishTurn();
      }
    } else if (property.type === 'tax') {
      setGameState(prev => {
        const updatedPlayers = prev.players.map(p => 
          p.id === currentPlayer.id ? { ...p, money: p.money - property.price } : p
        );
        return { ...prev, players: updatedPlayers };
      });
      addLog(`${currentPlayer.name} ${t('paidTax')} ${property.price} DA.`);
      checkBankruptcy(currentPlayer.id, currentPlayer.money - property.price);
      finishTurn();
    } else if (property.type === 'go-to-jail') {
      setGameState(prev => {
        const updatedPlayers = prev.players.map(p => 
          p.id === currentPlayer.id ? { ...p, position: 10 } : p
        );
        return { ...prev, players: updatedPlayers };
      });
      addLog(`${currentPlayer.name} ${t('goToJail')}!`);
      nextTurn(); // No double turn if sent to jail
    } else if (property.type === 'chance') {
      drawCard('Chance');
    } else if (property.type === 'chest') {
      drawCard('Community Chest');
    } else {
      finishTurn();
    }
  };

  const buyProperty = (isDouble: boolean = false) => {
    if (!showPropertyModal) return;
    const property = showPropertyModal;
    const currentPlayer = gameState.players[gameState.currentPlayerIndex];

    if (currentPlayer.money >= property.price) {
      setGameState(prev => {
        const updatedPlayers = prev.players.map(p => 
          p.id === currentPlayer.id 
            ? { ...p, money: p.money - property.price, properties: [...p.properties, property.id] } 
            : p
        );
        return {
          ...prev,
          players: updatedPlayers,
          properties: { ...prev.properties, [property.id]: currentPlayer.id.toString() }
        };
      });
      addLog(`${currentPlayer.name} ${t('bought')} ${getPropName(property.id)} ${t('for')} ${property.price} DA`);
    } else {
      addLog(`${currentPlayer.name} ${t('notEnoughMoney')} ${getPropName(property.id)}`);
    }
    setShowPropertyModal(null);
    
    if (isDouble) {
      addLog(`${currentPlayer.name} ${t('rolledDoubles')}`);
    } else {
      nextTurn();
    }
  };

  const checkBankruptcy = (playerId: number, money: number) => {
    if (money < 0) {
      setGameState(prev => {
        const updatedPlayers = prev.players.map(p => 
          p.id === playerId ? { ...p, isBankrupt: true } : p
        );
        const activePlayers = updatedPlayers.filter(p => !p.isBankrupt);
        if (activePlayers.length === 1) {
          setWinner(activePlayers[0]);
        }
        return { ...prev, players: updatedPlayers };
      });
      addLog(`${gameState.players[playerId].name} ${t('bankrupt')}!`);
    }
  };

  const buyHouse = (propertyId: string) => {
    const property = BOARD_DATA.find(p => p.id === propertyId);
    if (!property) return;

    const currentPlayer = gameState.players[gameState.currentPlayerIndex];
    const housePrice = 5000; // Updated house price

    if (currentPlayer.money >= housePrice && (gameState.houses[propertyId] || 0) < 5) {
      setGameState(prev => ({
        ...prev,
        players: prev.players.map(p => p.id === currentPlayer.id ? { ...p, money: p.money - housePrice } : p),
        houses: { ...prev.houses, [propertyId]: (prev.houses[propertyId] || 0) + 1 }
      }));
      addLog(`${currentPlayer.name} ${t('builtHouse')} ${getPropName(property.id)} ${t('for')} ${housePrice} DA`);
    }
  };

  const resetGame = () => {
    setGameState({
      players: INITIAL_PLAYERS,
      currentPlayerIndex: 0,
      properties: {},
      houses: {},
      dice: [1, 1],
      logs: [t('welcome')],
      chanceCards: shuffle(CHANCE_CARDS),
      communityChestCards: shuffle(COMMUNITY_CHEST_CARDS),
      currentCard: null,
      language: gameState.language,
    });
    setWinner(null);
    setShowPropertyModal(null);
  };

  const getPlayersOnSquare = (pos: number) => {
    return gameState.players.filter(p => p.position === pos && !p.isBankrupt);
  };

  return (
    <div 
      className="min-h-screen bg-slate-100 p-4 md:p-8 font-sans text-slate-900"
      dir={gameState.language === 'ar' ? 'rtl' : 'ltr'}
    >
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Column: Game Info & Logs */}
        <div className="lg:col-span-3 space-y-6 order-2 lg:order-1">
          <div className="bg-white rounded-2xl shadow-xl p-6 border border-slate-200">
            <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
              <User className="w-5 h-5 text-indigo-600" />
              {t('players')}
            </h2>
            <div className="space-y-4">
              {gameState.players.map((player, idx) => (
                <div 
                  key={player.id} 
                  className={`p-4 rounded-xl border-2 transition-all ${
                    gameState.currentPlayerIndex === idx 
                      ? 'border-indigo-500 bg-indigo-50 shadow-md' 
                      : 'border-transparent bg-slate-50'
                  } ${player.isBankrupt ? 'opacity-50 grayscale' : ''}`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: player.color }} />
                      {player.name}
                    </span>
                    {player.isBankrupt && <span className="text-xs font-bold text-red-600 uppercase">{t('bankrupt')}</span>}
                  </div>
                  <div className="flex items-center gap-4 text-sm">
                    <span className="flex items-center gap-1 text-emerald-600 font-semibold">
                      <Coins className="w-4 h-4" />
                      {player.money} DA
                    </span>
                    <span className="flex items-center gap-1 text-slate-500">
                      <Building2 className="w-4 h-4" />
                      {player.properties.length}
                    </span>
                  </div>

                  {gameState.currentPlayerIndex !== idx && !player.isBankrupt && !winner && (
                    <button
                      onClick={() => setShowTradeModal(player.id)}
                      className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 bg-indigo-100 text-indigo-600 rounded-lg text-xs font-bold hover:bg-indigo-200 transition-colors border border-indigo-200"
                    >
                      <ArrowLeftRight className="w-3 h-3" />
                      {t('trade')}
                    </button>
                  )}

                  {/* Property Management */}
                  {gameState.currentPlayerIndex === idx && player.properties.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-slate-200 space-y-2">
                      <div className="text-[10px] font-bold text-slate-400 uppercase">{t('yourProperties')}</div>
                      <div className="max-h-32 overflow-y-auto space-y-1 pr-1 custom-scrollbar">
                        {player.properties.map(propId => {
                          const prop = BOARD_DATA.find(p => p.id === propId);
                          if (!prop || prop.type !== 'property') return null;
                          const houses = gameState.houses[propId] || 0;
                          const canBuild = checkFullSet(prop, player.id.toString()) && houses < 5;
                          
                          return (
                            <div key={propId} className="flex items-center justify-between bg-white p-2 rounded-lg border border-slate-100 shadow-sm">
                              <div className="flex items-center gap-2">
                                <div className={`w-2 h-4 rounded-sm ${COLOR_MAP[prop.colorGroup]}`} />
                                <span className="text-[10px] font-bold truncate max-w-[80px]">{getPropName(propId)}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] text-slate-400">{houses} 🏠</span>
                                {canBuild && (
                                  <button 
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      buyHouse(propId);
                                    }}
                                    className="px-2 py-0.5 bg-indigo-100 text-indigo-600 rounded text-[9px] font-bold hover:bg-indigo-200"
                                  >
                                    +{5000} DA
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-xl p-6 border border-slate-200 h-[400px] flex flex-col">
            <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
              <History className="w-5 h-5 text-indigo-600" />
              {t('gameLog')}
            </h2>
            <div className="flex-1 overflow-y-auto space-y-2 pr-2 custom-scrollbar">
              {gameState.logs.map((log, i) => (
                <div key={i} className="text-sm text-slate-600 border-l-2 border-slate-200 pl-3 py-1">
                  {log}
                </div>
              ))}
              <div ref={logEndRef} />
            </div>
          </div>
        </div>

        {/* Center Column: The Board */}
        <div className="lg:col-span-6 order-1 lg:order-2">
          <div className="relative aspect-square bg-slate-200 rounded-xl shadow-2xl p-2 grid grid-cols-11 grid-rows-11 gap-1 border-4 border-slate-800 overflow-hidden">
            
            {/* Board Squares */}
            {BOARD_DATA.map((square) => {
              // Calculate grid position
              let gridArea = "";
              if (square.position <= 10) { // Bottom row (10 to 0)
                gridArea = `11 / ${11 - square.position}`;
              } else if (square.position <= 20) { // Left column (11 to 20)
                gridArea = `${21 - square.position} / 1`;
              } else if (square.position <= 30) { // Top row (21 to 30)
                gridArea = `1 / ${square.position - 19}`;
              } else { // Right column (31 to 39)
                gridArea = `${square.position - 29} / 11`;
              }

              const playersHere = getPlayersOnSquare(square.position);
              const ownerId = gameState.properties[square.id];
              const owner = ownerId ? gameState.players[parseInt(ownerId)] : null;

              return (
                <div 
                  key={square.id}
                  style={{ gridArea }}
                  className={`relative bg-white border border-slate-300 flex flex-col items-center justify-between p-1 text-[8px] md:text-[10px] leading-tight text-center group transition-colors hover:bg-slate-50`}
                >
                  {/* Color Bar */}
                  {square.type === 'property' && (
                    <div className={`absolute top-0 left-0 right-0 h-1/4 ${COLOR_MAP[square.colorGroup]}`} />
                  )}
                  
                  <div className={`z-10 mt-auto mb-auto font-bold uppercase ${square.type === 'property' ? 'pt-2' : ''}`}>
                    {getPropName(square.id)}
                  </div>

                  {square.price > 0 && (
                    <div className="z-10 font-mono text-slate-500">{square.price} DA</div>
                  )}

                  {/* Owner Indicator */}
                  {owner && (
                    <div 
                      className="absolute inset-0 opacity-20 pointer-events-none"
                      style={{ backgroundColor: owner.color }}
                    />
                  )}

                  {/* House Indicators */}
                  {gameState.houses[square.id] > 0 && (
                    <div className="absolute top-1 right-1 flex gap-0.5 z-30">
                      {Array.from({ length: gameState.houses[square.id] }).map((_, i) => (
                        <div key={i} className="w-1.5 h-1.5 bg-green-500 rounded-full border border-white" />
                      ))}
                    </div>
                  )}

                  {/* Player Tokens */}
                  <div className="absolute inset-0 flex items-center justify-center gap-1 pointer-events-none z-20">
                    {playersHere.map(p => (
                      <motion.div
                        key={p.id}
                        layoutId={`player-${p.id}`}
                        className="w-3 h-3 md:w-4 md:h-4 rounded-full border-2 border-white shadow-lg"
                        style={{ backgroundColor: p.color }}
                        initial={false}
                        transition={{ type: "spring", stiffness: 300, damping: 30 }}
                      />
                    ))}
                  </div>
                </div>
              );
            })}

            {/* Center Area */}
            <div className="col-start-2 col-end-11 row-start-2 row-end-11 bg-slate-50 flex flex-col items-center justify-center p-8 text-center">
              <motion.div 
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                className="mb-8"
              >
                <h1 className="text-4xl md:text-6xl font-black text-slate-800 tracking-tighter uppercase italic">
                  Algerian<br/>
                  <span className="text-indigo-600">Monopoly</span>
                </h1>
              </motion.div>

              <div className="flex gap-4 mb-8">
                <AnimatePresence mode="wait">
                  {gameState.dice.map((d, i) => (
                    <motion.div
                      key={`${i}-${d}`}
                      initial={{ rotate: -180, scale: 0 }}
                      animate={{ rotate: 0, scale: 1 }}
                      exit={{ rotate: 180, scale: 0 }}
                      className="w-16 h-16 bg-white rounded-xl shadow-lg border-2 border-slate-200 flex items-center justify-center text-3xl font-bold text-slate-800"
                    >
                      {isRolling ? <RefreshCw className="w-8 h-8 animate-spin text-slate-400" /> : d}
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>

              <button
                onClick={handleRoll}
                disabled={isRolling || !!winner || !!showPropertyModal}
                className={`px-10 py-4 rounded-full font-bold text-xl shadow-xl transition-all transform hover:scale-105 active:scale-95 flex items-center gap-3 ${
                  isRolling || !!winner || !!showPropertyModal
                    ? 'bg-slate-300 text-slate-500 cursor-not-allowed'
                    : 'bg-indigo-600 text-white hover:bg-indigo-700'
                }`}
              >
                <Dice5 className={`w-6 h-6 ${isRolling ? 'animate-bounce' : ''}`} />
                {isRolling ? t('rolling') : t('rollDice')}
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Game Stats & Actions */}
        <div className="lg:col-span-3 space-y-6 order-3">
          <div className="bg-white rounded-2xl shadow-xl p-6 border border-slate-200">
            <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
              <Info className="w-5 h-5 text-indigo-600" />
              {t('gameInfo')}
            </h2>
            <div className="space-y-4 text-sm text-slate-600">
              <div className="flex justify-between items-center">
                <span>{t('currentTurn')}:</span>
                <span className="font-bold text-slate-900">{gameState.players[gameState.currentPlayerIndex].name}</span>
              </div>
              <div className="flex justify-between items-center">
                <span>{t('lastRoll')}:</span>
                <span className="font-bold text-slate-900">{gameState.dice[0] + gameState.dice[1]}</span>
              </div>
              
              <div className="pt-4 border-t border-slate-100 space-y-2">
                <div className="text-xs font-bold text-slate-400 uppercase">{t('language')}</div>
                <div className="flex gap-2">
                  {(['en', 'fr', 'ar'] as Language[]).map(lang => (
                    <button
                      key={lang}
                      onClick={() => setGameState(prev => ({ ...prev, language: lang }))}
                      className={`flex-1 py-2 rounded-lg border text-xs font-bold transition-all ${
                        gameState.language === lang 
                          ? 'bg-indigo-600 border-indigo-600 text-white' 
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {lang.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100">
                <button 
                  onClick={resetGame}
                  className="w-full py-2 px-4 rounded-lg border-2 border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition-colors flex items-center justify-center gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  {t('resetGame')}
                </button>
              </div>
            </div>
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-100">
              <div className="text-emerald-600 font-bold text-xs uppercase mb-1">{t('totalCash')}</div>
              <div className="text-2xl font-black text-emerald-700">
                {gameState.players.reduce((acc, p) => acc + p.money, 0)} DA
              </div>
            </div>
            <div className="bg-indigo-50 p-4 rounded-2xl border border-indigo-100">
              <div className="text-indigo-600 font-bold text-xs uppercase mb-1">{t('properties')}</div>
              <div className="text-2xl font-black text-indigo-700">
                {Object.keys(gameState.properties).length}/28
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Card Modal */}
      <AnimatePresence>
        {gameState.currentCard && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white rounded-3xl shadow-2xl max-w-sm w-full overflow-hidden border-8 border-slate-100"
            >
              <div className={`h-16 ${gameState.currentCard.type === 'Chance' ? 'bg-orange-500' : 'bg-blue-500'} flex items-center justify-center`}>
                <h3 className="text-xl font-black text-white uppercase tracking-widest">
                  {gameState.currentCard.type}
                </h3>
              </div>
              <div className="p-8 text-center space-y-6">
                <div className="text-lg font-medium text-slate-700 leading-relaxed italic">
                  "{getCardDesc(gameState.currentCard.card.id)}"
                </div>
                
                <button 
                  onClick={() => {
                    setGameState(prev => ({ ...prev, currentCard: null }));
                    nextTurn();
                  }}
                  className="w-full py-4 bg-slate-800 text-white rounded-2xl font-bold shadow-lg hover:bg-slate-900 transition-all transform hover:scale-105 active:scale-95"
                >
                  {t('continue')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Property Purchase Modal */}
      <AnimatePresence>
        {showPropertyModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden"
            >
              <div className={`h-24 ${COLOR_MAP[showPropertyModal.colorGroup]} flex items-center justify-center`}>
                <h3 className="text-2xl font-black text-white uppercase tracking-wider drop-shadow-md">
                  {getPropName(showPropertyModal.id)}
                </h3>
              </div>
              <div className="p-8 space-y-6">
                <div className="flex justify-between items-center text-slate-500 font-bold uppercase text-xs tracking-widest">
                  <span>{t('price')}</span>
                  <span>{t('rent')}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-4xl font-black text-slate-800">{showPropertyModal.price} DA</span>
                  <span className="text-4xl font-black text-indigo-600">{showPropertyModal.rent} DA</span>
                </div>
                
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500">{t('yourBalance')}:</span>
                    <span className="font-bold text-slate-800">{gameState.players[gameState.currentPlayerIndex].money} DA</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-500">{t('afterPurchase')}:</span>
                    <span className={`font-bold ${gameState.players[gameState.currentPlayerIndex].money >= showPropertyModal.price ? 'text-emerald-600' : 'text-red-600'}`}>
                      {gameState.players[gameState.currentPlayerIndex].money - showPropertyModal.price} DA
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <button 
                    onClick={() => {
                      setShowPropertyModal(null);
                      nextTurn();
                    }}
                    className="py-4 rounded-2xl font-bold text-slate-500 hover:bg-slate-100 transition-colors"
                  >
                    {t('pass')}
                  </button>
                  <button 
                    onClick={() => buyProperty((showPropertyModal as any).isDouble)}
                    disabled={gameState.players[gameState.currentPlayerIndex].money < showPropertyModal.price}
                    className={`py-4 rounded-2xl font-bold text-white shadow-lg transition-all transform hover:scale-105 active:scale-95 ${
                      gameState.players[gameState.currentPlayerIndex].money < showPropertyModal.price
                        ? 'bg-slate-300 cursor-not-allowed'
                        : 'bg-indigo-600 hover:bg-indigo-700'
                    }`}
                  >
                    {t('buyNow')}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Trade Modal */}
      <AnimatePresence>
        {showTradeModal !== null && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white rounded-[32px] shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[90vh]"
            >
              <div className="p-8 border-b border-slate-100 flex items-center justify-between bg-indigo-50/50">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-indigo-100 rounded-2xl flex items-center justify-center">
                    <ArrowLeftRight className="w-6 h-6 text-indigo-600" />
                  </div>
                  <div>
                    <h2 className="text-2xl font-black text-slate-800 tracking-tight">{t('trade')}</h2>
                    <p className="text-slate-500 text-sm font-medium">{t('tradeWith')} {gameState.players[showTradeModal].name}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setShowTradeModal(null)}
                  className="w-10 h-10 rounded-full hover:bg-slate-200 flex items-center justify-center text-slate-400 transition-colors"
                >
                  ✕
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-8 grid grid-cols-1 md:grid-cols-2 gap-8 custom-scrollbar">
                {/* Current Player Side */}
                <TradeSide 
                  player={gameState.players[gameState.currentPlayerIndex]} 
                  title={t('offering')}
                  onMoneyChange={(val: number) => setTradeOffer(prev => ({ ...prev, offeredMoney: val }))}
                  onPropertyToggle={(id: string) => setTradeOffer(prev => ({
                    ...prev,
                    offeredPropertyIds: prev.offeredPropertyIds.includes(id) 
                      ? prev.offeredPropertyIds.filter(p => p !== id)
                      : [...prev.offeredPropertyIds, id]
                  }))}
                  selectedProperties={tradeOffer.offeredPropertyIds}
                  moneyValue={tradeOffer.offeredMoney}
                  gameState={gameState}
                  t={t}
                  getPropName={getPropName}
                />

                {/* Target Player Side */}
                <TradeSide 
                  player={gameState.players[showTradeModal]} 
                  title={t('requesting')}
                  onMoneyChange={(val: number) => setTradeOffer(prev => ({ ...prev, requestedMoney: val }))}
                  onPropertyToggle={(id: string) => setTradeOffer(prev => ({
                    ...prev,
                    requestedPropertyIds: prev.requestedPropertyIds.includes(id) 
                      ? prev.requestedPropertyIds.filter(p => p !== id)
                      : [...prev.requestedPropertyIds, id]
                  }))}
                  selectedProperties={tradeOffer.requestedPropertyIds}
                  moneyValue={tradeOffer.requestedMoney}
                  gameState={gameState}
                  t={t}
                  getPropName={getPropName}
                />
              </div>

              <div className="p-8 bg-slate-50 border-t border-slate-100 flex gap-4">
                <button 
                  onClick={() => setShowTradeModal(null)}
                  className="flex-1 py-4 rounded-2xl font-bold text-slate-500 hover:bg-slate-200 transition-colors"
                >
                  {t('cancelTrade')}
                </button>
                <button 
                  onClick={() => initiateTrade({
                    ...tradeOffer,
                    fromPlayerId: gameState.currentPlayerIndex,
                    toPlayerId: showTradeModal
                  })}
                  className="flex-1 py-4 rounded-2xl font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-lg shadow-indigo-200 transition-all transform hover:scale-[1.02] active:scale-[0.98]"
                >
                  {t('proposeTrade')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Active Trade Notification */}
      <AnimatePresence>
        {gameState.currentTrade && (
          <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 w-full max-w-md px-4">
            <motion.div
              initial={{ y: 100, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 100, opacity: 0 }}
              className="bg-white rounded-3xl shadow-2xl border-2 border-indigo-500 p-6 flex flex-col gap-4"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-indigo-100 rounded-2xl flex items-center justify-center flex-shrink-0">
                  <ArrowLeftRight className="w-6 h-6 text-indigo-600" />
                </div>
                <div className="flex-1">
                  <h3 className="font-black text-slate-800 leading-tight">
                    {gameState.players[gameState.currentTrade.fromPlayerId].name} {t('tradeProposed')}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">{t('tradeWith')} {gameState.players[gameState.currentTrade.toPlayerId].name}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-[10px]">
                <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100">
                  <div className="font-black text-slate-400 uppercase mb-2">{t('offering')}</div>
                  <div className="font-bold text-emerald-600 mb-1">{gameState.currentTrade.offeredMoney} DA</div>
                  <div className="text-slate-600">{gameState.currentTrade.offeredPropertyIds.length} {t('properties')}</div>
                </div>
                <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100">
                  <div className="font-black text-slate-400 uppercase mb-2">{t('requesting')}</div>
                  <div className="font-bold text-indigo-600 mb-1">{gameState.currentTrade.requestedMoney} DA</div>
                  <div className="text-slate-600">{gameState.currentTrade.requestedPropertyIds.length} {t('properties')}</div>
                </div>
              </div>

              <div className="flex gap-3">
                <button 
                  onClick={declineTrade}
                  className="flex-1 py-3 rounded-xl font-bold text-slate-500 hover:bg-slate-100 transition-colors border border-slate-200"
                >
                  {t('declineTrade')}
                </button>
                <button 
                  onClick={acceptTrade}
                  className="flex-1 py-3 rounded-xl font-bold text-white bg-indigo-600 hover:bg-indigo-700 shadow-lg shadow-indigo-100 transition-all"
                >
                  {t('acceptTrade')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Winner Modal */}
      <AnimatePresence>
        {winner && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md">
            <motion.div 
              initial={{ opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-white rounded-[40px] shadow-2xl max-w-lg w-full p-12 text-center space-y-8"
            >
              <div className="w-24 h-24 bg-yellow-100 rounded-full flex items-center justify-center mx-auto">
                <Trophy className="w-12 h-12 text-yellow-600" />
              </div>
              <div className="space-y-2">
                <h2 className="text-5xl font-black text-slate-800 tracking-tight">{t('winner')}!</h2>
                <p className="text-slate-500 text-xl font-medium">{t('congratulations')}, {winner.name}!</p>
              </div>
              <div className="bg-slate-50 p-8 rounded-3xl border border-slate-100 grid grid-cols-2 gap-8">
                <div>
                  <div className="text-slate-400 font-bold text-xs uppercase mb-1">{t('finalWealth')}</div>
                  <div className="text-3xl font-black text-emerald-600">{winner.money} DA</div>
                </div>
                <div>
                  <div className="text-slate-400 font-bold text-xs uppercase mb-1">{t('properties')}</div>
                  <div className="text-3xl font-black text-indigo-600">{winner.properties.length}</div>
                </div>
              </div>
              <button 
                onClick={resetGame}
                className="w-full py-5 bg-indigo-600 text-white rounded-3xl font-bold text-xl shadow-xl hover:bg-indigo-700 transition-all transform hover:scale-105 active:scale-95 flex items-center justify-center gap-3"
              >
                <RefreshCw className="w-6 h-6" />
                {t('playAgain')}
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <style dangerouslySetInnerHTML={{ __html: `
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #e2e8f0;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #cbd5e1;
        }
      `}} />
    </div>
  );
}

function TradeSide({ 
  player, 
  title, 
  onMoneyChange, 
  onPropertyToggle, 
  selectedProperties, 
  moneyValue,
  gameState,
  t,
  getPropName
}: any) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-black text-slate-400 uppercase tracking-wider">{title}</h3>
        <div className="flex items-center gap-2 px-3 py-1 bg-slate-100 rounded-full">
          <div className="w-2 h-2 rounded-full" style={{ backgroundColor: player.color }} />
          <span className="text-xs font-bold text-slate-600">{player.name}</span>
        </div>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-bold text-slate-500 flex items-center gap-1">
          <Coins className="w-3 h-3" />
          {t('money')} (Max: {player.money} DA)
        </label>
        <div className="relative">
          <input 
            type="number" 
            min="0"
            max={player.money}
            value={moneyValue}
            onChange={(e) => onMoneyChange(Math.min(player.money, Math.max(0, parseInt(e.target.value) || 0)))}
            className="w-full px-4 py-3 bg-slate-50 border-2 border-slate-100 rounded-2xl focus:border-indigo-500 focus:outline-none font-mono font-bold text-indigo-600 transition-all"
          />
          <div className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">DA</div>
        </div>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-bold text-slate-500 flex items-center gap-1">
          <Building2 className="w-3 h-3" />
          {t('properties')}
        </label>
        <div className="grid grid-cols-1 gap-2 max-h-64 overflow-y-auto pr-2 custom-scrollbar">
          {player.properties.length === 0 ? (
            <div className="text-center py-8 bg-slate-50 rounded-2xl border-2 border-dashed border-slate-100 text-slate-400 text-xs font-medium italic">
              {t('noProperties')}
            </div>
          ) : (
            player.properties.map((propId: string) => {
              const prop = BOARD_DATA.find(p => p.id === propId);
              if (!prop) return null;
              const isSelected = selectedProperties.includes(propId);
              return (
                <button
                  key={propId}
                  onClick={() => onPropertyToggle(propId)}
                  className={`flex items-center gap-3 p-3 rounded-2xl border-2 transition-all text-left ${
                    isSelected 
                      ? 'border-indigo-500 bg-indigo-50 shadow-sm' 
                      : 'border-slate-100 bg-white hover:border-slate-200'
                  }`}
                >
                  <div className={`w-3 h-6 rounded-md ${COLOR_MAP[prop.colorGroup]}`} />
                  <div className="flex-1">
                    <div className="text-[10px] font-black text-slate-800 uppercase leading-none mb-1">{getPropName(propId)}</div>
                    <div className="text-[9px] font-bold text-slate-400">{prop.price} DA</div>
                  </div>
                  {isSelected && <div className="w-5 h-5 bg-indigo-600 rounded-full flex items-center justify-center text-white text-[10px]">✓</div>}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
