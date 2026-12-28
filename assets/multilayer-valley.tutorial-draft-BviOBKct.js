var e=`{
  "format": "zhezhi-tutorial-draft",
  "version": 2,
  "draft": {
    "id": "fa573664-c10b-4519-8051-5f4e90534d74",
    "title": "一条谷线折起右侧两层纸",
    "steps": [
      {
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "viewportId": "diagram-main",
        "id": "8fb4fb7a-efe6-4608-912c-70efebb5c8ad",
        "name": "先看第 1 步的折痕",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "236960b7-e991-49d8-84c2-5d8b231ccbbd",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "看第 1 步的方纸。两条对角线是谷折，水平中线是山折。按空格看它怎样收拢。",
              "layout": "card",
              "side": "right",
              "offset": 10,
              "maxWidth": 365,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "manual"
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "viewportId": "diagram-window",
        "id": "808f482d-ab38-4781-84f9-250d7f0f12a1",
        "name": "看看三角形是怎么折出来的",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "daf5f35e-b819-4efe-bb7f-27ed63786377",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "b947e529-d523-44bb-a376-4b28924267a1"
            ],
            "config": {
              "outline": true,
              "color": "#00786a",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.26,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "3548649a-15be-4f52-8433-75163393b24e",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "b947e529-d523-44bb-a376-4b28924267a1"
            ],
            "config": {
              "gesture": "click",
              "duration": 1900,
              "hold": 460,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "a5b24163-d53e-4e38-b178-e1e4a8e21ea4",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "b947e529-d523-44bb-a376-4b28924267a1"
            ],
            "config": {
              "title": "",
              "body": "打开「步骤动画」并从头播放。看左右两边怎样沿山折向内收，方纸怎样叠成多层三角形。看完后关闭动画。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 270,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "c95e267c-8df1-4bf6-b1c2-3abe1ba29486",
            "label": "观看步骤动画",
            "enabled": true,
            "type": "core.stepAnimation",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 1,
              "errorText": "请打开本步动画，从头播放到结束，再关闭动画窗口。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "b0984483-210b-46b7-979c-9438d423941f",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2400
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "c95e267c-8df1-4bf6-b1c2-3abe1ba29486"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "viewportId": "diagram-window",
        "id": "d0c5c7a7-8816-46d1-b804-11a0df1eca20",
        "name": "进入折序第 2 步",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "ce68e5fc-da6e-4d4e-b894-33c0d2ab8d4d",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "28fcd9c4-3135-4532-b69d-45cb45fae705"
            ],
            "config": {
              "outline": true,
              "color": "#00786a",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.26,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "c696406c-6efc-4480-828e-5a40505773f8",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "28fcd9c4-3135-4532-b69d-45cb45fae705"
            ],
            "config": {
              "gesture": "click",
              "duration": 1900,
              "hold": 460,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "908c0749-f008-4a52-b4f8-555185c7ea10",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "28fcd9c4-3135-4532-b69d-45cb45fae705"
            ],
            "config": {
              "title": "",
              "body": "点击「下一步」，看刚才的正方形收拢成三角形。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 270,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "ed205759-2202-449d-a0d6-5055425cd642",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 1,
              "result": "solved",
              "checkLine": false,
              "style": "any",
              "layerCount": 0,
              "foldedFaces": "",
              "requireStackTurn": false,
              "requireTopLayer": false,
              "effect": "any",
              "x1": 0,
              "y1": 0,
              "x2": 0,
              "y2": 0,
              "tolerance": 1,
              "checkSide": false,
              "x": 0,
              "y": 0,
              "errorText": "请核对折序步号、折线效果和固定纸面后重试。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "b3b30193-34c8-4080-bd23-39a476125949",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2400
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "ed205759-2202-449d-a0d6-5055425cd642"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "viewportId": "diagram-main",
        "id": "42c565d5-3d6d-4e7d-b1e8-7f9f3132014f",
        "name": "找到右边最上面的两层",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "26a50a2a-3dcd-4815-813d-61dfce5a035e",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "ceffcb8e-a8ce-4611-9e6f-00a0c85501cc"
            ],
            "config": {
              "outline": true,
              "color": "#00786a",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.26,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "d649799c-cd40-4aef-aecc-95bf7c3a98c9",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "ceffcb8e-a8ce-4611-9e6f-00a0c85501cc"
            ],
            "config": {
              "gesture": "hover",
              "duration": 1900,
              "hold": 460,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "5114296f-8d02-4151-89b7-6d0c50f970a3",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "把鼠标停在右半边。这里叠了四层，今天只翻最上面的两层。看右上角，当前纸面是 F1，下一层是 F3。按空格继续。",
              "layout": "card",
              "side": "right",
              "offset": 10,
              "maxWidth": 270,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "76f7ea88-8fda-4d3d-9ab8-92de9901e162",
            "label": "局部纸层与层序调整检测",
            "enabled": true,
            "type": "core.layerOrder",
            "version": 1,
            "targetIds": [
              "ceffcb8e-a8ce-4611-9e6f-00a0c85501cc"
            ],
            "config": {
              "step": 2,
              "action": "inspectLayers",
              "order": "F1、F3、F4、F5",
              "face": 1,
              "under": 2,
              "errorText": "请核对当前视角下的纸面编号和顺序。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "c7ab0422-7cad-4c66-8320-283f5db90b9e",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2400
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "hybrid",
          "condition": {
            "op": "leaf",
            "moduleId": "76f7ea88-8fda-4d3d-9ab8-92de9901e162"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "viewportId": "card-after",
        "id": "9b1be899-8bbd-4e81-bb73-6404196b0b80",
        "name": "在展开图上认出 F1 和 F3",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "fad54a62-c8ba-4b3a-bc6b-58899dc3e82d",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "50c867c7-72fb-4e1f-ae76-08b62dc6a6ae",
              "0eac2d1d-cdba-4510-a32c-8349a9cba725"
            ],
            "config": {
              "outline": true,
              "color": "#007795",
              "width": 2,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.17,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.26,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "1c57cb71-d76e-4283-b15f-9eb0e8f9ad82",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "看右侧「操作后 CP2」。上方的大三角形是 F1，右上角的小三角形是 F3。两块纸沿斜边相连，折好后叠在右侧。按空格继续。",
              "layout": "card",
              "side": "right",
              "offset": 10,
              "maxWidth": 270,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "manual"
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "viewportId": "diagram-window",
        "id": "e3a51565-4480-4c57-9fec-ec91f41e1c94",
        "name": "开启选面",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "1007329d-cbfe-4ab7-9e80-e9808bca57bf",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "6a167263-1344-489a-9e00-30a282c66e15"
            ],
            "config": {
              "outline": true,
              "color": "#00786a",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.26,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "f00abc8d-6bb1-43ee-bd61-5cdeac4d6d48",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "6a167263-1344-489a-9e00-30a282c66e15"
            ],
            "config": {
              "gesture": "click",
              "duration": 1900,
              "hold": 460,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "ffa8351c-a76f-4305-9b1c-75741fb7a20f",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "6a167263-1344-489a-9e00-30a282c66e15"
            ],
            "config": {
              "title": "",
              "body": "在「操作后 CP2」下点击「选择纸面」，指定下一条谷线作用于哪些层。",
              "layout": "anchor",
              "side": "left",
              "offset": 10,
              "maxWidth": 270,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "02279839-e94a-480a-9993-b3958102f76e",
            "label": "表层观察与选面检测",
            "enabled": true,
            "type": "core.paperScope",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "action": "openScope",
              "minLayers": 2,
              "followHover": true,
              "errorText": "请在操作后 CP 中只选中主图对应的表层。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "89254918-4963-4aa7-92d3-e9d02c60580c",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2400
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "02279839-e94a-480a-9993-b3958102f76e"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "viewportId": "card-after",
        "id": "415cca53-2b27-436a-a96a-8503c2ea2bca",
        "name": "拖一下选中两面",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "3fe4439d-0097-4fb3-9dde-40f6354892cb",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "50c867c7-72fb-4e1f-ae76-08b62dc6a6ae",
              "0eac2d1d-cdba-4510-a32c-8349a9cba725"
            ],
            "config": {
              "outline": true,
              "color": "#007795",
              "width": 2,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.17,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.26,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "7c89e213-a778-4c8b-b449-4801f4da17b6",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "50c867c7-72fb-4e1f-ae76-08b62dc6a6ae",
              "0eac2d1d-cdba-4510-a32c-8349a9cba725"
            ],
            "config": {
              "gesture": "drag",
              "duration": 3000,
              "hold": 460,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "f335e4c3-3655-4cd3-9372-fc305cf83827",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "从顶部大三角形 F1 拖到右上小三角形 F3，一次选好两面。也可以分别点击。再点一次可取消多选的纸面。",
              "layout": "card",
              "side": "right",
              "offset": 10,
              "maxWidth": 270,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "dc57f0f9-317c-41dd-bf5d-ec9f1eb3bfbf",
            "label": "表层观察与选面检测",
            "enabled": true,
            "type": "core.paperScope",
            "version": 1,
            "targetIds": [
              "50c867c7-72fb-4e1f-ae76-08b62dc6a6ae",
              "0eac2d1d-cdba-4510-a32c-8349a9cba725"
            ],
            "config": {
              "step": 2,
              "action": "selectSet",
              "minLayers": 2,
              "followHover": true,
              "errorText": "请在操作后 CP2 中选中上方大面 F1 和右上小面 F3。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "e575bd34-63cf-426b-9985-30fa197c402c",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2400
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "dc57f0f9-317c-41dd-bf5d-ec9f1eb3bfbf"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "viewportId": "diagram-window",
        "id": "b9976443-1e31-4622-b59f-03a4b273ff24",
        "name": "选择谷线",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "6e540ad0-1217-4dbb-bdfa-84db59ea3844",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "1043b485-0757-46c3-bd52-18bb24574932"
            ],
            "config": {
              "outline": true,
              "color": "#00786a",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.26,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "c43b7af4-8cd1-4587-87b5-536db30bc232",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "1043b485-0757-46c3-bd52-18bb24574932"
            ],
            "config": {
              "gesture": "click",
              "duration": 1900,
              "hold": 460,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "4af75339-1e4a-43d0-807e-9bb1e22835fb",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "1043b485-0757-46c3-bd52-18bb24574932"
            ],
            "config": {
              "title": "",
              "body": "已选好两层。点「谷线」，准备把右侧的纸翻向左边。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 270,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "ac0b01fe-a429-4e92-9fdd-52a854ace87e",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "1043b485-0757-46c3-bd52-18bb24574932"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点「谷线」。",
              "successText": ""
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "b39fe39d-2e94-4d25-b702-e52360857bbf",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2400
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "ac0b01fe-a429-4e92-9fdd-52a854ace87e"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "viewportId": "diagram-window",
        "id": "67f8e3bc-0962-465a-8256-8cc2542355d6",
        "name": "选择折叠",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "1a222354-edb7-44d0-a008-b1adeb1b4c4f",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "23d952e3-dd04-43e6-8962-af53f0ab46b7"
            ],
            "config": {
              "outline": true,
              "color": "#00786a",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.26,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "74194ba2-516b-4dae-aa66-9150a1700a33",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "23d952e3-dd04-43e6-8962-af53f0ab46b7"
            ],
            "config": {
              "gesture": "click",
              "duration": 1900,
              "hold": 460,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "e98971f5-eea6-425a-894c-659192c79994",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "23d952e3-dd04-43e6-8962-af53f0ab46b7"
            ],
            "config": {
              "title": "",
              "body": "点「折叠」，让翻过去的纸层留在左边。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 270,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "ad17f46e-27e3-4b68-adf0-2dfc2125e41f",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "23d952e3-dd04-43e6-8962-af53f0ab46b7"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点「折叠」。",
              "successText": ""
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "d9a44eac-9b1d-4a8e-8126-0c9d6e42a407",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2400
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "ad17f46e-27e3-4b68-adf0-2dfc2125e41f"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "viewportId": "diagram-window",
        "id": "b1457caa-7deb-44d6-8a75-11d5e7eb6b5e",
        "name": "选择线段",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "0d98c984-3fd2-4e8e-a211-caab5e549773",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "a6ab4d84-7264-4443-9733-02bb162c861e"
            ],
            "config": {
              "outline": true,
              "color": "#00786a",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.26,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "6facc553-4d36-4f73-b13b-8bc1a17118ff",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "a6ab4d84-7264-4443-9733-02bb162c861e"
            ],
            "config": {
              "gesture": "click",
              "duration": 1900,
              "hold": 460,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "e500a5a8-49ba-49d0-8883-4260a49e2116",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "a6ab4d84-7264-4443-9733-02bb162c861e"
            ],
            "config": {
              "title": "",
              "body": "点「线段」。只要在主图画一次，折线就会同时作用在刚才选中的两层。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 270,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "280f69c0-bb86-4f7e-97b0-a239af1be38b",
            "label": "点击检测",
            "enabled": true,
            "type": "core.clickCheck",
            "version": 1,
            "targetIds": [
              "a6ab4d84-7264-4443-9733-02bb162c861e"
            ],
            "config": {
              "keyboard": true,
              "button": "primary",
              "count": 1,
              "strategy": "any",
              "repeat": true,
              "onError": "keep",
              "errorText": "请点「线段」。",
              "successText": ""
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "7c17bd06-cb57-42a5-b83c-e081bb8cc899",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2400
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "280f69c0-bb86-4f7e-97b0-a239af1be38b"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "viewportId": "diagram-main",
        "id": "e75bf635-38cb-4660-a999-4c0a7c2fbd2f",
        "name": "沿竖直中线画一条谷线",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "e1e7df54-0349-46df-a30b-6d1f32f0f309",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "82bc0dc1-0ac9-434e-a784-aba4a8b68893",
              "f9ff660a-c887-4ab1-96c3-ee2b6136983d"
            ],
            "config": {
              "outline": true,
              "color": "#00786a",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.26,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "c5259b7c-bfc9-4c9e-9f76-59732dc29d97",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "82bc0dc1-0ac9-434e-a784-aba4a8b68893",
              "f9ff660a-c887-4ab1-96c3-ee2b6136983d"
            ],
            "config": {
              "gesture": "click",
              "duration": 3000,
              "hold": 460,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "52882209-dd6d-418d-8c69-0838c0fd3cce",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "点三角形顶点，再点底边中点。中线经过好几层，但只有 F1 和 F3 参与这次翻折。",
              "layout": "card",
              "side": "right",
              "offset": 10,
              "maxWidth": 270,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "97187c27-8733-4165-8be1-094e224b94af",
            "label": "折序画线结果检测",
            "enabled": true,
            "type": "core.diagramLine",
            "version": 1,
            "targetIds": [
              "82bc0dc1-0ac9-434e-a784-aba4a8b68893",
              "f9ff660a-c887-4ab1-96c3-ee2b6136983d"
            ],
            "config": {
              "tolerance": 1,
              "errorText": "请从三角形顶点向下画到底边中点。画错可撤销重来。",
              "style": "valley"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "61d235ef-c196-4705-b27b-72cbee1b95a1",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "result": "drawn",
              "checkLine": true,
              "style": "valley",
              "layerCount": 2,
              "foldedFaces": "F1、F3",
              "requireStackTurn": false,
              "requireTopLayer": false,
              "effect": "fold",
              "x1": 100,
              "y1": 100,
              "x2": 100,
              "y2": 200,
              "tolerance": 1,
              "checkSide": false,
              "x": 0,
              "y": 0,
              "errorText": "请撤销画错的线。确认选中 F1、F3，在主图从顶点向底边中点画谷线。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "6436b576-6835-4632-85ca-99a301c44e95",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2400
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "all",
            "children": [
              {
                "op": "leaf",
                "moduleId": "97187c27-8733-4165-8be1-094e224b94af"
              },
              {
                "op": "leaf",
                "moduleId": "61d235ef-c196-4705-b27b-72cbee1b95a1"
              }
            ]
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "viewportId": "diagram-window",
        "id": "3c6fd10a-0843-4349-bcac-f1980e451979",
        "name": "看右侧两层怎样翻到左边",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "fb927b82-74b4-4e9b-82dd-39e7d2dd8c6a",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "b947e529-d523-44bb-a376-4b28924267a1"
            ],
            "config": {
              "outline": true,
              "color": "#00786a",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.26,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "1c9141e1-d6a1-4db5-9908-f40d8a1a1a23",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "b947e529-d523-44bb-a376-4b28924267a1"
            ],
            "config": {
              "gesture": "click",
              "duration": 1900,
              "hold": 460,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "872040fe-4e6d-42bf-884b-0306c3fb30cb",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "b947e529-d523-44bb-a376-4b28924267a1"
            ],
            "config": {
              "title": "",
              "body": "打开「步骤动画」，从头播放。看右边的两层一起向左翻，底下的纸尖留在原处。看完后关闭动画。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 270,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "65f50e29-0926-4b26-b6fc-e7e2d8fef61c",
            "label": "观看步骤动画",
            "enabled": true,
            "type": "core.stepAnimation",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "errorText": "请打开本步动画，从头播放到结束，再关闭动画窗口。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "7878ecf5-2d01-4e06-90ed-5bc3b3840a7f",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2400
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "65f50e29-0926-4b26-b6fc-e7e2d8fef61c"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "viewportId": "diagram-window",
        "id": "b8150532-b157-481d-91d7-a2a27e7156b3",
        "name": "进入下一步前选择固定侧",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "45f844ab-54f4-48da-a7b7-7c3b7553ad74",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "28fcd9c4-3135-4532-b69d-45cb45fae705"
            ],
            "config": {
              "outline": true,
              "color": "#00786a",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.26,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "b8abe354-1d70-4e07-b06c-629ee43b6ea6",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "28fcd9c4-3135-4532-b69d-45cb45fae705"
            ],
            "config": {
              "gesture": "click",
              "duration": 1900,
              "hold": 460,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "32edd97f-bf40-4eff-a46d-700040409f5b",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "28fcd9c4-3135-4532-b69d-45cb45fae705"
            ],
            "config": {
              "title": "",
              "body": "点「下一步」。要把纸层从右往左翻，先告诉软件哪一侧要保持原位。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 270,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "55c8397d-816a-4fac-b93d-ae89e0629229",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "result": "fixed-required",
              "checkLine": true,
              "style": "valley",
              "layerCount": 2,
              "foldedFaces": "F1、F3",
              "requireStackTurn": false,
              "requireTopLayer": false,
              "effect": "fold",
              "x1": 100,
              "y1": 100,
              "x2": 100,
              "y2": 200,
              "tolerance": 1,
              "checkSide": false,
              "x": 0,
              "y": 0,
              "errorText": "请撤销画错的线。确认选中 F1、F3，在主图从顶点向底边中点画谷线。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "243f876a-8b1d-4f45-9d21-458c11bfc54f",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2400
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "55c8397d-816a-4fac-b93d-ae89e0629229"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "viewportId": "diagram-main",
        "id": "04277242-b1e9-4fcb-b02c-ccdd409e84b8",
        "name": "固定左边",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "2515398c-9bb8-4cd3-b720-6b7a2ed7d9c8",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "3f0a1c33-10b5-4e16-88e3-c4d4c7cec8e3"
            ],
            "config": {
              "outline": true,
              "color": "#00786a",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "off",
              "maskColor": "#515760",
              "opacity": 0.26,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "66c93585-4b4b-41b0-8c81-4c12d00a65dd",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "3f0a1c33-10b5-4e16-88e3-c4d4c7cec8e3"
            ],
            "config": {
              "gesture": "click",
              "duration": 1900,
              "hold": 460,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "16345e5b-7f19-4418-8c3a-57326b21174b",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "点主图左半边的标记处。保持左边不动，让右侧选中的两层沿中线翻过去。",
              "layout": "card",
              "side": "right",
              "offset": 10,
              "maxWidth": 270,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "78db766d-3631-4816-b9fa-aef1193676f1",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "result": "fixed",
              "checkLine": true,
              "style": "valley",
              "layerCount": 2,
              "foldedFaces": "F1、F3",
              "requireStackTurn": false,
              "requireTopLayer": false,
              "effect": "fold",
              "x1": 100,
              "y1": 100,
              "x2": 100,
              "y2": 200,
              "tolerance": 1,
              "checkSide": true,
              "x": 50,
              "y": 20,
              "errorText": "请重新选面，点击左半边的标记处，保留左侧纸面。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "1884ab5e-4b15-4670-97a8-bb5c689dd6b1",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2400
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "78db766d-3631-4816-b9fa-aef1193676f1"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "viewportId": "diagram-window",
        "id": "51f3e0f7-b3dd-4e5b-b977-385d8401641a",
        "name": "查看折后的纸层",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "d7d56c2e-74a1-421b-a6c4-b58104f0a081",
            "label": "高亮",
            "enabled": true,
            "type": "core.highlight",
            "version": 1,
            "targetIds": [
              "28fcd9c4-3135-4532-b69d-45cb45fae705"
            ],
            "config": {
              "outline": true,
              "color": "#00786a",
              "width": 2.5,
              "dash": false,
              "fill": true,
              "fillColor": "#00a69b",
              "fillOpacity": 0.12,
              "animation": "breathe",
              "frequency": 0.6,
              "amplitude": 0.35,
              "loops": 0,
              "geometryMode": "individual",
              "mask": "dim",
              "maskColor": "#515760",
              "opacity": 0.26,
              "priority": 0,
              "padding": 3
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "84b04820-4746-4a64-b6f9-47771c018a76",
            "label": "鼠标引导",
            "enabled": true,
            "type": "core.mouseGuide",
            "version": 1,
            "targetIds": [
              "28fcd9c4-3135-4532-b69d-45cb45fae705"
            ],
            "config": {
              "gesture": "click",
              "duration": 1900,
              "hold": 460,
              "loop": true,
              "color": "#cc6725",
              "path": []
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "156d6298-9158-481d-9cb8-af2a106b6f7a",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [
              "28fcd9c4-3135-4532-b69d-45cb45fae705"
            ],
            "config": {
              "title": "",
              "body": "点击「下一步」，核对实际折好的主图。",
              "layout": "anchor",
              "side": "right",
              "offset": 10,
              "maxWidth": 270,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "1f40ebca-a321-417a-ba53-7748ca32f7ff",
            "label": "折序结果检测",
            "enabled": true,
            "type": "core.diagramResult",
            "version": 1,
            "targetIds": [],
            "config": {
              "step": 2,
              "result": "solved",
              "checkLine": true,
              "style": "valley",
              "layerCount": 2,
              "foldedFaces": "F1、F3",
              "requireStackTurn": false,
              "requireTopLayer": false,
              "effect": "fold",
              "x1": 100,
              "y1": 100,
              "x2": 100,
              "y2": 200,
              "tolerance": 1,
              "checkSide": true,
              "x": 50,
              "y": 20,
              "errorText": "请撤销画错的线。确认选中 F1、F3，在主图从顶点向底边中点画谷线。"
            },
            "delayMs": 0,
            "lifetime": "step"
          },
          {
            "id": "a4c09b3a-1027-4ae5-9d06-91011291e84c",
            "label": "反馈",
            "enabled": true,
            "type": "core.feedback",
            "version": 1,
            "targetIds": [],
            "config": {
              "sourceModule": "",
              "errorText": "",
              "successText": "",
              "errorColor": "#933c25",
              "successColor": "#166745",
              "duration": 2400
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "condition",
          "condition": {
            "op": "leaf",
            "moduleId": "1f40ebca-a321-417a-ba53-7748ca32f7ff"
          }
        }
      },
      {
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "viewportId": "diagram-main",
        "id": "e94b9198-4c27-4caf-8d7a-6084e9c38b30",
        "name": "一次画线，翻动两层",
        "enabled": true,
        "practice": "isolated",
        "allowSkip": false,
        "modules": [
          {
            "id": "6ba4a234-63dc-4351-89f1-8a4b04065b67",
            "label": "文字",
            "enabled": true,
            "type": "core.text",
            "version": 1,
            "targetIds": [],
            "config": {
              "title": "",
              "body": "右侧两层已经翻到左边。因为下面的纸尖没有动，外轮廓仍是三角形。记住这个方法，先选面，再画一条谷线。按空格完成。",
              "layout": "card",
              "side": "right",
              "offset": 10,
              "maxWidth": 270,
              "fontSize": 16,
              "color": "#ffffff",
              "background": "#263b3e",
              "dismissible": false
            },
            "delayMs": 0,
            "lifetime": "step"
          }
        ],
        "completion": {
          "mode": "manual"
        }
      }
    ],
    "targets": [
      {
        "id": "b947e529-d523-44bb-a376-4b28924267a1",
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.project.animation",
          "role": "control"
        }
      },
      {
        "id": "28fcd9c4-3135-4532-b69d-45cb45fae705",
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.step.next",
          "role": "control"
        }
      },
      {
        "id": "1043b485-0757-46c3-bd52-18bb24574932",
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.lineType.valley",
          "role": "control"
        }
      },
      {
        "id": "23d952e3-dd04-43e6-8962-af53f0ab46b7",
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.fold.fold",
          "role": "control"
        }
      },
      {
        "id": "a6ab4d84-7264-4443-9733-02bb162c861e",
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.tool.line",
          "role": "control"
        }
      },
      {
        "id": "6a167263-1344-489a-9e00-30a282c66e15",
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "phase": "main",
        "kind": "ui",
        "viewportId": "diagram-window",
        "locator": {
          "locatorVersion": 2,
          "windowRole": "workbench",
          "anchor": "diagram.cp.faces",
          "role": "control",
          "itemKey": "d1b6821f-5e5f-4e9a-a4f6-340d906300d2"
        }
      },
      {
        "id": "ceffcb8e-a8ce-4611-9e6f-00a0c85501cc",
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "phase": "main",
        "kind": "region",
        "viewportId": "diagram-main",
        "businessStepId": "d7ab484a-9775-422a-9caf-221e35c61da2",
        "stateId": "91b3f447-13fa-4746-8b1a-d11c33780496",
        "locator": {
          "shape": "circle",
          "points": [
            [
              140,
              180
            ],
            [
              148,
              180
            ]
          ]
        },
        "geometryHint": {
          "points": [
            [
              140,
              180
            ]
          ]
        }
      },
      {
        "id": "3f0a1c33-10b5-4e16-88e3-c4d4c7cec8e3",
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "phase": "main",
        "kind": "region",
        "viewportId": "diagram-main",
        "businessStepId": "d7ab484a-9775-422a-9caf-221e35c61da2",
        "stateId": "91b3f447-13fa-4746-8b1a-d11c33780496",
        "locator": {
          "shape": "circle",
          "points": [
            [
              60,
              180
            ],
            [
              68,
              180
            ]
          ]
        },
        "geometryHint": {
          "points": [
            [
              60,
              180
            ]
          ]
        }
      },
      {
        "id": "82bc0dc1-0ac9-434e-a784-aba4a8b68893",
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "phase": "main",
        "kind": "point",
        "viewportId": "diagram-main",
        "businessStepId": "d7ab484a-9775-422a-9caf-221e35c61da2",
        "stateId": "91b3f447-13fa-4746-8b1a-d11c33780496",
        "locator": {
          "drawingPoint": "model",
          "x": 100,
          "y": 100
        },
        "geometryHint": {
          "points": [
            [
              100,
              100
            ]
          ]
        }
      },
      {
        "id": "f9ff660a-c887-4ab1-96c3-ee2b6136983d",
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "phase": "main",
        "kind": "point",
        "viewportId": "diagram-main",
        "businessStepId": "d7ab484a-9775-422a-9caf-221e35c61da2",
        "stateId": "91b3f447-13fa-4746-8b1a-d11c33780496",
        "locator": {
          "drawingPoint": "model",
          "x": 100,
          "y": 200
        },
        "geometryHint": {
          "points": [
            [
              100,
              200
            ]
          ]
        }
      },
      {
        "id": "50c867c7-72fb-4e1f-ae76-08b62dc6a6ae",
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "businessStepId": "d7ab484a-9775-422a-9caf-221e35c61da2",
        "stateId": "d1b6821f-5e5f-4e9a-a4f6-340d906300d2",
        "phase": "after",
        "viewportId": "card-after",
        "kind": "material-face",
        "locator": {
          "materialId": "[\\"[\\\\\\"00dd21fb-be33-479a-a795-4293ba589afe\\\\\\",\\\\\\"00dd21fb-be33-479a-a795-4293ba589afe::split:2\\\\\\",\\\\\\"1ce34622-9ead-46d3-b980-887d86cb8fcf\\\\\\",\\\\\\"1ce34622-9ead-46d3-b980-887d86cb8fcf::split:2\\\\\\",\\\\\\"4b95a90b-d548-4e5f-b29a-47404d05236a\\\\\\",\\\\\\"f82ed29e-e1f7-4d53-abd1-b27a556404a7\\\\\\"]\\"]",
          "outerSignature": "0,0;100000000,0;50000000,50000000",
          "holeSignatures": [],
          "sourceIds": [
            "4b95a90b-d548-4e5f-b29a-47404d05236a",
            "fold-link:new0:0:0",
            "fold-link:new1:0:0"
          ]
        }
      },
      {
        "id": "0eac2d1d-cdba-4510-a32c-8349a9cba725",
        "workspaceId": "diagram",
        "documentRef": "multi-valley-exercise",
        "businessStepId": "d7ab484a-9775-422a-9caf-221e35c61da2",
        "stateId": "d1b6821f-5e5f-4e9a-a4f6-340d906300d2",
        "phase": "after",
        "viewportId": "card-after",
        "kind": "material-face",
        "locator": {
          "materialId": "[\\"[\\\\\\"00dd21fb-be33-479a-a795-4293ba589afe\\\\\\",\\\\\\"00dd21fb-be33-479a-a795-4293ba589afe::split:2\\\\\\",\\\\\\"1ce34622-9ead-46d3-b980-887d86cb8fcf\\\\\\",\\\\\\"1ce34622-9ead-46d3-b980-887d86cb8fcf::split:2\\\\\\",\\\\\\"4b95a90b-d548-4e5f-b29a-47404d05236a\\\\\\",\\\\\\"f82ed29e-e1f7-4d53-abd1-b27a556404a7\\\\\\"]\\"]",
          "outerSignature": "100000000,0;100000000,50000000;50000000,50000000",
          "holeSignatures": [],
          "sourceIds": [
            "1ce34622-9ead-46d3-b980-887d86cb8fcf",
            "fold-link:new1:0:0",
            "fold-link:new2:0:0::split:2"
          ]
        }
      }
    ],
    "names": {
      "b947e529-d523-44bb-a376-4b28924267a1": "步骤动画",
      "28fcd9c4-3135-4532-b69d-45cb45fae705": "下一步",
      "1043b485-0757-46c3-bd52-18bb24574932": "谷线",
      "23d952e3-dd04-43e6-8962-af53f0ab46b7": "折叠",
      "a6ab4d84-7264-4443-9733-02bb162c861e": "线段",
      "6a167263-1344-489a-9e00-30a282c66e15": "操作后 CP2 的选择纸面",
      "ceffcb8e-a8ce-4611-9e6f-00a0c85501cc": "右侧重叠处",
      "3f0a1c33-10b5-4e16-88e3-c4d4c7cec8e3": "左侧固定区",
      "82bc0dc1-0ac9-434e-a784-aba4a8b68893": "主图顶点",
      "f9ff660a-c887-4ab1-96c3-ee2b6136983d": "底边中点",
      "50c867c7-72fb-4e1f-ae76-08b62dc6a6ae": "F1 · 上方大三角形",
      "0eac2d1d-cdba-4510-a32c-8349a9cba725": "F3 · 右上方小三角形"
    },
    "workspaceDependencies": []
  },
  "presentation": {
    "version": 1,
    "main": {
      "nodes": {}
    },
    "steps": {}
  }
}`;export{e as default};